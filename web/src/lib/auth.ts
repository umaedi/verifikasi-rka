import "server-only";
import { notFound, redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { prisma } from "./db";
import { AKSES } from "./peran";
import { readSession } from "./session";

export async function getCurrentUser() {
  const sesi = await readSession();
  if (!sesi) return null;
  const user = await prisma.user.findUnique({ where: { id: sesi.uid } });
  if (!user || !user.aktif) return null;
  // sesi terbit sebelum ganti/reset sandi tidak berlaku lagi (iat dibulatkan ke detik)
  if (user.sandiDiubahAt && sesi.terbit + 999 < user.sandiDiubahAt.getTime()) return null;
  return user;
}

/** Tujuan setelah login yang diizinkan: hanya halaman verifikasi tanda tangan /v/<uuid> (D56), mencegah open redirect. */
export function lanjutAman(x: unknown): string | null {
  return typeof x === "string" && /^\/v\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x) ? x : null;
}

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Halaman/aksi yang butuh login dan salah satu peran. Akun dengan sandi sementara diarahkan ganti sandi. */
export async function requireUser(roles: readonly Role[] = AKSES.semua): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.wajibGantiSandi) redirect("/akun/sandi");
  if (user.role === "none") redirect("/akses");
  // halaman di luar wewenang peran: 404, tanpa mengungkap isinya
  if (!roles.includes(user.role)) notFound();
  return user;
}

export async function audit(
  actorId: string | null,
  action: string,
  entity: string,
  entityId: string,
  payload: Record<string, unknown> = {},
) {
  await prisma.auditLog.create({
    data: { actorId, action, entity, entityId, payload: payload as object },
  });
}
