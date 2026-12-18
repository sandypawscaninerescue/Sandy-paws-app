import { getObject, storageDriver } from "@/lib/storage";
import { HOME_CHECK_BUCKET } from "@/lib/homecheck/constants";
import { contentTypeForPath } from "@/lib/homecheck/media";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export async function GET(request: Request) {
  if (storageDriver() !== "local") return new Response("Not found", { status: 404 });
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return new Response("Sign in as staff.", { status: 401 });

  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  const kind = url.searchParams.get("kind");
  const row = await prisma.homeCheck.findUnique({ where: { id } });
  if (!row || row.filesDeletedAt || (kind !== "video" && kind !== "id" && kind !== "mail")) {
    return new Response("Not found", { status: 404 });
  }
  const path = kind === "video" ? row.videoPath : kind === "mail" ? row.mailDocPath : row.idDocPath;
  if (!path) return new Response("Not found", { status: 404 });
  const bytes = await getObject(HOME_CHECK_BUCKET, path);
  if (!bytes) return new Response("Not found", { status: 404 });

  const type = contentTypeForPath(path);
  const size = bytes.length;
  const range = request.headers.get("range");
  const common = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(range);
    if (!match) return new Response("Range not satisfiable", { status: 416 });
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : size - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
      return new Response("Range not satisfiable", { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const slice = bytes.subarray(start, end + 1);
    return new Response(new Uint8Array(slice), {
      status: 206,
      headers: {
        ...common,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": String(slice.length),
      },
    });
  }
  return new Response(new Uint8Array(bytes), { headers: { ...common, "Content-Length": String(size) } });
}
