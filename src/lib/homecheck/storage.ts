import { HOME_CHECK_BUCKET, MAX_VIDEO_BYTES } from "@/lib/homecheck/constants";
import { deleteObject, getObject, storageDriver, supabaseConfig } from "@/lib/storage";

export type StorageAuth = {
  url: string;
  serviceRoleKey: string;
  fetchImpl?: typeof fetch;
};

const readyBuckets = new Set<string>();

export function resetHomeCheckBucketCache() {
  readyBuckets.clear();
}

export function encodeStoragePath(path: string) {
  return path.split("/").filter(Boolean).map(encodeURIComponent).join("/");
}

export function absoluteStorageUrl(supabaseUrl: string, pathAndQuery: string) {
  if (/^https?:\/\//i.test(pathAndQuery)) return pathAndQuery;
  const base = supabaseUrl.replace(/\/$/, "");
  if (pathAndQuery.startsWith("/storage/v1/")) return `${base}${pathAndQuery}`;
  const path = pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`;
  return `${base}/storage/v1${path}`;
}

export function signedUploadPutUrl(supabaseUrl: string, objectPath: string, token: string) {
  const encoded = encodeStoragePath(`${HOME_CHECK_BUCKET}/${objectPath}`);
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/upload/sign/${encoded}?token=${encodeURIComponent(token)}`;
}

function authFromEnv(): StorageAuth {
  const { url, serviceRoleKey, configured } = supabaseConfig();
  if (!configured) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. The service role key stays on the server.");
  }
  return { url, serviceRoleKey };
}

function headersFor(auth: StorageAuth, json = false) {
  return {
    Authorization: `Bearer ${auth.serviceRoleKey}`,
    apikey: auth.serviceRoleKey,
    ...(json ? { "Content-Type": "application/json" } : {}),
  };
}

export async function ensureHomeCheckBucket(auth: StorageAuth = authFromEnv()) {
  const key = `${auth.url}:${HOME_CHECK_BUCKET}`;
  if (readyBuckets.has(key)) return;
  const fetchImpl = auth.fetchImpl ?? fetch;
  const payload = {
    id: HOME_CHECK_BUCKET,
    name: HOME_CHECK_BUCKET,
    public: false,
    file_size_limit: MAX_VIDEO_BYTES,
  };
  const created = await fetchImpl(`${auth.url}/storage/v1/bucket`, {
    method: "POST",
    headers: headersFor(auth, true),
    body: JSON.stringify(payload),
  });
  if (!created.ok && created.status !== 409) {
    const text = await created.text();
    if (!/already exists|duplicate/i.test(text)) {
      throw new Error(`Could not prepare the private bucket "${HOME_CHECK_BUCKET}": ${text.slice(0, 180)}`);
    }
  }
  if (!created.ok) {
    const updated = await fetchImpl(`${auth.url}/storage/v1/bucket/${HOME_CHECK_BUCKET}`, {
      method: "PUT",
      headers: headersFor(auth, true),
      body: JSON.stringify({ public: false, file_size_limit: MAX_VIDEO_BYTES }),
    });
    if (!updated.ok) {
      const text = await updated.text();
      throw new Error(`Could not keep the home-checks bucket private: ${text.slice(0, 180)}`);
    }
  }
  readyBuckets.add(key);
}

function tokenFromSignResponse(body: { token?: string; url?: string }) {
  if (body.token) return body.token;
  if (!body.url) return "";
  const query = body.url.split("?")[1] ?? "";
  return new URLSearchParams(query).get("token") ?? "";
}

export async function createSignedUploadUrl(objectPath: string, auth: StorageAuth = authFromEnv()) {
  await ensureHomeCheckBucket(auth);
  const fetchImpl = auth.fetchImpl ?? fetch;
  const response = await fetchImpl(
    `${auth.url}/storage/v1/object/upload/sign/${encodeStoragePath(`${HOME_CHECK_BUCKET}/${objectPath}`)}`,
    {
      method: "POST",
      headers: { ...headersFor(auth), "x-upsert": "true" },
    },
  );
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Could not prepare the upload (${response.status}): ${text.slice(0, 180)}`);
  }
  const body = (await response.json()) as { token?: string; url?: string };
  const token = tokenFromSignResponse(body);
  if (!token) throw new Error("Supabase did not return an upload token.");
  return { token, uploadUrl: signedUploadPutUrl(auth.url, objectPath, token) };
}

export async function createSignedDownloadUrl(
  objectPath: string,
  expiresIn: number,
  auth: StorageAuth = authFromEnv(),
) {
  if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
    throw new Error("Signed download URLs need an expiration in seconds.");
  }
  const fetchImpl = auth.fetchImpl ?? fetch;
  const response = await fetchImpl(
    `${auth.url}/storage/v1/object/sign/${encodeStoragePath(`${HOME_CHECK_BUCKET}/${objectPath}`)}`,
    {
      method: "POST",
      headers: headersFor(auth, true),
      body: JSON.stringify({ expiresIn }),
    },
  );
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Could not open the file (${response.status}): ${text.slice(0, 180)}`);
  }
  const body = (await response.json()) as { signedURL?: string; signedUrl?: string };
  const signed = body.signedURL || body.signedUrl;
  if (!signed) throw new Error("Supabase did not return a signed URL.");
  return absoluteStorageUrl(auth.url, signed);
}

export async function statStoredObject(objectPath: string, auth: StorageAuth = authFromEnv()) {
  const fetchImpl = auth.fetchImpl ?? fetch;
  const response = await fetchImpl(
    `${auth.url}/storage/v1/object/${encodeStoragePath(`${HOME_CHECK_BUCKET}/${objectPath}`)}`,
    { method: "HEAD", headers: headersFor(auth) },
  );
  if (response.status === 400 || response.status === 404) return null;
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Could not check the upload (${response.status}): ${text.slice(0, 180)}`);
  }
  const size = Number(response.headers.get("content-length") ?? "0");
  const contentType = (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  return { size, contentType };
}

export async function uploadedObjectStat(objectPath: string) {
  if (storageDriver() === "supabase") return statStoredObject(objectPath);
  const bytes = await getObject(HOME_CHECK_BUCKET, objectPath);
  if (!bytes) return null;
  return { size: bytes.length, contentType: "" };
}

export async function deleteHomeCheckFiles(videoPath: string, idDocPath: string, mailDocPath?: string | null) {
  await deleteObject(HOME_CHECK_BUCKET, videoPath);
  await deleteObject(HOME_CHECK_BUCKET, idDocPath);
  if (mailDocPath) await deleteObject(HOME_CHECK_BUCKET, mailDocPath);
}
