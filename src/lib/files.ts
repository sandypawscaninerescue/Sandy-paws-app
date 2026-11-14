import { prisma } from "@/lib/db";
import { deleteObject, putObject, type StorageBucket } from "@/lib/storage";

export type { StorageBucket };

const MIME_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/heic": ".heic",
  "image/heif": ".heif",
  "application/pdf": ".pdf",
};

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export function sanitizeFilename(name: string) {
  const base = name.split(/[/\\]/).pop() ?? "file";
  const cleaned = base.replace(/[^\w.\- ()]+/g, "_").slice(0, 120);
  return cleaned || "file";
}

export function isAllowedMime(mime: string) {
  return mime in MIME_EXT;
}

export async function storeBytes(options: {
  bytes: Buffer;
  originalName: string;
  mimeType: string;
  uploadedById?: string | null;
  bucket?: StorageBucket;
}) {
  const ext = MIME_EXT[options.mimeType];
  if (!ext) {
    throw new Error("Upload a PDF or a JPG, PNG, WEBP, or GIF image.");
  }
  if (options.bytes.length === 0) {
    throw new Error("That file is empty.");
  }
  if (options.bytes.length > MAX_UPLOAD_BYTES) {
    throw new Error("Files need to be 10 MB or smaller.");
  }
  const bucket = options.bucket ?? "photos";
  const key = `${new Date().getUTCFullYear()}/${crypto.randomUUID()}${ext}`;
  await putObject(bucket, key, options.bytes, options.mimeType);
  return prisma.storedFile.create({
    data: {
      bucket,
      storageKey: key,
      originalName: sanitizeFilename(options.originalName),
      mimeType: options.mimeType,
      sizeBytes: options.bytes.length,
      uploadedById: options.uploadedById ?? null,
    },
  });
}

export async function storeUploadedFile(file: File, uploadedById?: string | null, bucket: StorageBucket = "photos") {
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Choose a file to upload.");
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  return storeBytes({
    bytes,
    originalName: file.name || "upload",
    mimeType: file.type || "application/octet-stream",
    uploadedById,
    bucket,
  });
}

export function filesFromForm(formData: FormData, name: string) {
  return formData
    .getAll(name)
    .filter((value): value is File => value instanceof File && value.size > 0);
}

export async function deleteStoredFile(fileId: string) {
  const file = await prisma.storedFile.findUnique({ where: { id: fileId } });
  if (!file) return;
  await prisma.storedFile.delete({ where: { id: fileId } });
  await deleteObject(file.bucket, file.storageKey);
}
