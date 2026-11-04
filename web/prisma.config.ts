// Satu berkas .env di root repo dipakai bersama oleh web dan worker Python.
import path from "node:path";
import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ path: path.resolve(__dirname, "..", ".env"), quiet: true });

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL belum diisi. Tambahkan DATABASE_URL=postgresql://... ke berkas .env di root repo verifikasi-rka (lihat .env.example).",
  );
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
