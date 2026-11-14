import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export type StorageBucket = "photos" | "records" | "contracts";

type ObjectStore = {
  put(bucket: string, key: string, body: Buffer, contentType: string): Promise<void>;
  get(bucket: string, key: string): Promise<Buffer | null>;
  delete(bucket: string, key: string): Promise<void>;
};

function assertKey(key: string) {
  if (!/^[a-zA-Z0-9/._-]+$/.test(key) || key.includes("..")) {
    throw new Error("Invalid storage key");
  }
}

function localRoot() {
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.STORAGE_LOCAL_DIR || "storage");
}

function localStore(): ObjectStore {
  return {
    async put(bucket, key, body) {
      assertKey(key);
      const full = path.resolve(/*turbopackIgnore: true*/ localRoot(), bucket, key);
      const root = path.resolve(/*turbopackIgnore: true*/ localRoot(), bucket);
      if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, body);
    },
    async get(bucket, key) {
      assertKey(key);
      const full = path.resolve(/*turbopackIgnore: true*/ localRoot(), bucket, key);
      const root = path.resolve(/*turbopackIgnore: true*/ localRoot(), bucket);
      if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
      try {
        return await readFile(full);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async delete(bucket, key) {
      assertKey(key);
      const full = path.resolve(/*turbopackIgnore: true*/ localRoot(), bucket, key);
      await rm(full, { force: true });
    },
  };
}

const readyBuckets = new Set<string>();

export function supabaseConfig() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "") ?? "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  return { url, serviceRoleKey, configured: Boolean(url && serviceRoleKey) };
}

export function bucketName(bucket: StorageBucket) {
  const names: Record<StorageBucket, string | undefined> = {
    photos: process.env.SUPABASE_BUCKET_PHOTOS,
    records: process.env.SUPABASE_BUCKET_RECORDS,
    contracts: process.env.SUPABASE_BUCKET_CONTRACTS,
  };
  return (names[bucket] || bucket).trim();
}

function supabaseStore(fetchImpl: typeof fetch = fetch): ObjectStore {
  const { url, serviceRoleKey } = supabaseConfig();
  if (!url || !serviceRoleKey) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Files are not stored on the server disk.");
  }
  const headers = {
    Authorization: `Bearer ${serviceRoleKey}`,
    apikey: serviceRoleKey,
  };

  async function ensureBucket(name: string) {
    if (readyBuckets.has(name)) return;
    const response = await fetchImpl(`${url}/storage/v1/bucket`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ id: name, name, public: false }),
    });
    if (!response.ok && response.status !== 409) {
      const text = await response.text();
      if (!/already exists|duplicate/i.test(text)) {
        throw new Error(`Could not prepare the private bucket "${name}": ${text.slice(0, 200)}`);
      }
    }
    readyBuckets.add(name);
  }

  return {
    async put(bucket, key, body, contentType) {
      assertKey(key);
      await ensureBucket(bucket);
      const response = await fetchImpl(`${url}/storage/v1/object/${bucket}/${key}`, {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": contentType || "application/octet-stream",
          "x-upsert": "true",
          "cache-control": "private, max-age=0",
        },
        body: new Uint8Array(body),
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Upload failed (${response.status}): ${text.slice(0, 200)}`);
      }
    },
    async get(bucket, key) {
      assertKey(key);
      const response = await fetchImpl(`${url}/storage/v1/object/${bucket}/${key}`, { headers });
      if (response.status === 400 || response.status === 404) return null;
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Download failed (${response.status}): ${text.slice(0, 200)}`);
      }
      return Buffer.from(await response.arrayBuffer());
    },
    async delete(bucket, key) {
      assertKey(key);
      const response = await fetchImpl(`${url}/storage/v1/object/${bucket}`, {
        method: "DELETE",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: [key] }),
      });
      if (!response.ok && response.status !== 404) {
        const text = await response.text();
        throw new Error(`Delete failed (${response.status}): ${text.slice(0, 200)}`);
      }
    },
  };
}

export function storageDriver() {
  const requested = process.env.STORAGE_DRIVER?.trim().toLowerCase();
  if (requested === "supabase" || requested === "local") return requested;
  return supabaseConfig().configured ? "supabase" : "local";
}

let cached: ObjectStore | null = null;

function store() {
  if (process.env.NODE_ENV === "production" && storageDriver() !== "supabase") {
    throw new Error("Production needs Supabase Storage. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and STORAGE_DRIVER=supabase.");
  }
  if (!cached) cached = storageDriver() === "supabase" ? supabaseStore() : localStore();
  return cached;
}

export async function putObject(bucket: string, key: string, body: Buffer, contentType: string) {
  await store().put(bucket, key, body, contentType);
}

export async function getObject(bucket: string, key: string) {
  return store().get(bucket, key);
}

export async function deleteObject(bucket: string, key: string) {
  await store().delete(bucket, key);
}

/** Test hook: talk to Supabase Storage with a stand-in for fetch. */
export function createSupabaseStoreForTests(fetchImpl: typeof fetch) {
  const previous = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_URL = process.env.SUPABASE_URL || "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "service-role-test";
  readyBuckets.clear();
  const created = supabaseStore(fetchImpl);
  return {
    store: created,
    restore() {
      if (previous === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = previous;
      if (previousKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
      readyBuckets.clear();
    },
  };
}
