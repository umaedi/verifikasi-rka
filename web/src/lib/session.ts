import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { requireEnv } from "./env";

export const SESSION_COOKIE = "vrka_session";
const MAX_AGE = 60 * 60 * 8; // 8 jam (satu hari kerja)

function key() {
  const secret = requireEnv(
    "SESSION_SECRET",
    "Isi dengan string acak minimal 32 karakter, mis. hasil: openssl rand -hex 32",
  );
  if (secret.length < 32) {
    throw new Error("SESSION_SECRET minimal 32 karakter. Buat ulang dengan: openssl rand -hex 32");
  }
  return new TextEncoder().encode(secret);
}

export async function createSession(userId: string) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

/** uid & waktu terbit (ms) sesi; waktu terbit dibandingkan dengan users.sandi_diubah_at. */
export async function readSession(): Promise<{ uid: string; terbit: number } | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return typeof payload.uid === "string" ? { uid: payload.uid, terbit: (payload.iat ?? 0) * 1000 } : null;
  } catch {
    return null; // token kedaluwarsa/rusak: pengguna diminta login ulang
  }
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}
