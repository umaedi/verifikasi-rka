import "server-only";
import { NextResponse } from "next/server";
import type { Role } from "@/generated/prisma/enums";
import { getCurrentUser, type CurrentUser } from "./auth";

/** Autentikasi untuk route handler: kembalikan user atau respons 401/403 JSON. */
export async function apiUser(
  roles: Role[] = ["admin", "verifikator"],
): Promise<{ user: CurrentUser; error?: never } | { user?: never; error: NextResponse }> {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ message: "Sesi berakhir. Silakan masuk kembali." }, { status: 401 }) };
  if (!roles.includes(user.role)) {
    return { error: NextResponse.json({ message: "Akun Anda tidak memiliki akses untuk aksi ini." }, { status: 403 }) };
  }
  return { user };
}
