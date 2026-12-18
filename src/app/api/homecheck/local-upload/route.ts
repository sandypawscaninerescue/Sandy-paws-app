import { HOME_CHECK_BUCKET, MAX_ID_BYTES, MAX_VIDEO_BYTES } from "@/lib/homecheck/constants";
import { normalizeContentType } from "@/lib/homecheck/media";
import { allowHomeCheckRequest, clientIp } from "@/lib/homecheck/rate-limit";
import { readUploadGrant } from "@/lib/homecheck/token";
import { putObject, storageDriver } from "@/lib/storage";

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function PUT(request: Request) {
  if (storageDriver() !== "local") return jsonError("Not found.", 404);
  if (!allowHomeCheckRequest(`local:${clientIp(request)}`, 60)) {
    return jsonError("Too many uploads from this network. Wait a few minutes and try again.", 429);
  }
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  const grant = readUploadGrant(url.searchParams.get("token"));
  if (!grant || (kind !== "video" && kind !== "id" && kind !== "mail")) {
    return jsonError("This upload link expired. Submit the home check again.", 400);
  }
  if (kind === "mail" && !grant.mailDocPath) {
    return jsonError("This home check does not include a piece of mail.", 400);
  }
  const expected = kind === "video" ? grant.videoType : kind === "mail" ? grant.mailDocType : grant.idDocType;
  if (!expected) return jsonError("That file type isn't allowed.", 415);
  const contentType = normalizeContentType(request.headers.get("content-type"));
  if (contentType !== expected) return jsonError("That file type isn't allowed.", 415);
  const max = kind === "video" ? MAX_VIDEO_BYTES : MAX_ID_BYTES;
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > max) {
    return jsonError(kind === "video" ? "The walkthrough is over the 50 MB limit." : "That file is over the 15 MB limit.", 413);
  }
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > max) {
    return jsonError(kind === "video" ? "The walkthrough is over the 50 MB limit." : "That file is over the 15 MB limit.", 413);
  }
  if (bytes.length < (kind === "video" ? 1024 : 32)) {
    return jsonError(kind === "video" ? "The recording was empty." : "That file was empty.", 400);
  }
  const path = kind === "video" ? grant.videoPath : kind === "mail" ? grant.mailDocPath : grant.idDocPath;
  if (!path) return jsonError("That file isn't part of this home check.", 400);
  try {
    await putObject(HOME_CHECK_BUCKET, path, bytes, contentType);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed.";
    console.error("homecheck local upload", message);
    return jsonError(message, 503);
  }
  return Response.json({ ok: true });
}
