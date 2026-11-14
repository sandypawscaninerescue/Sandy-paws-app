import path from "node:path";
import { PrismaClient } from "@/generated/prisma/client";

// Prisma CLI resolves a relative SQLite URL from the schema folder (prisma/).
// The generated client does not, so pin file: URLs to that same folder.
const databaseUrl = process.env.DATABASE_URL;
if (databaseUrl?.startsWith("file:")) {
  const filePath = databaseUrl.slice("file:".length);
  if (filePath.startsWith(".")) {
    process.env.DATABASE_URL = `file:${path.resolve(process.cwd(), "prisma", filePath)}`;
  }
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
