import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { requireEnv } from "./env";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function create() {
  const adapter = new PrismaPg({
    connectionString: requireEnv("DATABASE_URL", "Contoh: lihat .env.example."),
  });
  return new PrismaClient({ adapter });
}

// satu klien per proses; saat dev, hot reload tidak membuat koneksi baru
export const prisma = globalForPrisma.prisma ?? create();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
