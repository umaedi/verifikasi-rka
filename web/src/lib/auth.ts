import "server-only";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { prisma } from "./db";
import { readSession } from "./session";

export async function getCurrentUser() {
  const uid = await readSession();
  if (!uid) return null;
  return prisma.user.findUnique({ where: { id: uid } });
}

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Halaman/aksi yang butuh login dan salah satu peran. */
export async function requireUser(roles: Role[] = ["admin", "verifikator"]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) redirect("/akses");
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
