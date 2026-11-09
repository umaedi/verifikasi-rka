import "server-only";
import { NextResponse } from "next/server";
import type { Role } from "@/generated/prisma/enums";
import { getCurrentUser, type CurrentUser } from "./auth";
import { AKSES } from "./peran";

/** Autentikasi untuk route handler: kembalikan user atau respons 401/403 JSON. */
export async function apiUser(
  roles: readonly Role[] = AKSES.semua,
): Promise<{ user: CurrentUser; error?: never } | { user?: never; error: NextResponse }> {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ message: "Sesi berakhir. Silakan masuk kembali." }, { status: 401 }) };
  if (user.wajibGantiSandi) {
    return { error: NextResponse.json({ message: "Ganti kata sandi sementara Anda terlebih dahulu (menu Akun)." }, { status: 403 }) };
  }
  if (!roles.includes(user.role)) {
    return { error: NextResponse.json({ message: "Akun Anda tidak memiliki akses untuk aksi ini." }, { status: 403 }) };
  }
  return { user };
}

/** Baca body JSON; body yang bukan JSON valid dijawab 400, bukan 500. */
export async function bacaJson(req: Request): Promise<{ data: unknown; error?: never } | { data?: never; error: NextResponse }> {
  try {
    return { data: await req.json() };
  } catch {
    return { error: NextResponse.json({ message: "Body permintaan harus berupa JSON yang valid." }, { status: 400 }) };
  }
}
