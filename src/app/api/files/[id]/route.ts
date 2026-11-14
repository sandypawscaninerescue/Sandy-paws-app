import { NextResponse } from "next/server";
import { canViewFile, type FileLink } from "@/lib/access";
import { prisma } from "@/lib/db";
import { sanitizeFilename } from "@/lib/files";
import { getCurrentUser } from "@/lib/session";
import { getObject } from "@/lib/storage";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const file = await prisma.storedFile.findUnique({
    where: { id },
    include: {
      dogPhotos: { include: { dog: { select: { adopterId: true } } } },
      records: { include: { dog: { select: { adopterId: true } } } },
      contracts: { include: { dog: { select: { adopterId: true } } } },
      updatePhotos: { include: { update: { include: { dog: { select: { adopterId: true } } } } } },
    },
  });
  if (!file) return new NextResponse("Not found", { status: 404 });

  const links: FileLink[] = [
    ...file.dogPhotos.map((photo) => ({
      kind: "dog-photo" as const,
      isPublic: photo.isPublic,
      adopterId: photo.dog.adopterId,
    })),
    ...file.records.map((record) => ({ kind: "record" as const, adopterId: record.dog.adopterId })),
    ...file.contracts.map((contract) => ({
      kind: "contract" as const,
      adopterId: contract.dog.adopterId,
    })),
    ...file.updatePhotos.map((photo) => ({
      kind: "update-photo" as const,
      visibility: photo.update.visibility,
      adopterId: photo.update.dog.adopterId,
    })),
  ];
  const user = await getCurrentUser();
  if (!canViewFile(user, links)) {
    return new NextResponse(user ? "Forbidden" : "Not found", { status: user ? 403 : 404 });
  }
  const bytes = await getObject(file.bucket, file.storageKey);
  if (!bytes) return new NextResponse("Not found", { status: 404 });
  const filename = sanitizeFilename(file.originalName);
  const disposition = file.mimeType === "application/pdf" ? "attachment" : "inline";
  const sensitive = links.some((link) => link.kind === "record" || link.kind === "contract");
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `${disposition}; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": sensitive ? "private, no-store" : "private, max-age=3600",
    },
  });
}
