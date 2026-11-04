import "server-only";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { requireEnv } from "./env";

/** Folder unggahan, harus sama dengan UPLOAD_DIR worker. */
export function uploadDir(): string {
  const dir = requireEnv("UPLOAD_DIR", "Isi dengan folder absolut untuk menyimpan PDF unggahan (sama dengan worker).");
  if (!path.isAbsolute(dir) || !existsSync(dir) || !statSync(dir).isDirectory()) {
    throw new Error(`UPLOAD_DIR=${dir} harus berupa path absolut ke folder yang sudah ada. Buat foldernya atau perbaiki .env.`);
  }
  return dir;
}

export function resolveUpload(relPath: string): string {
  const base = uploadDir();
  const full = path.resolve(base, relPath);
  if (!full.startsWith(base + path.sep)) throw new Error(`path berkas di luar UPLOAD_DIR: ${relPath}`);
  return full;
}
