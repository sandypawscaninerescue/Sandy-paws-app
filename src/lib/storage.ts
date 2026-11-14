import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

function storageRoot() {
  return path.resolve(process.cwd(), process.env.STORAGE_LOCAL_DIR || "storage");
}

function resolveKey(key: string) {
  if (!/^[a-zA-Z0-9/._-]+$/.test(key) || key.includes("..")) {
    throw new Error("Invalid storage key");
  }
  const root = storageRoot();
  const full = path.resolve(root, key);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new Error("Invalid storage key");
  }
  return full;
}

export async function putObject(key: string, body: Buffer) {
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body);
}

export async function getObject(key: string) {
  try {
    return await readFile(resolveKey(key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function deleteObject(key: string) {
  await rm(resolveKey(key), { force: true });
}
