import "server-only";
import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

// Hash kata sandi: scrypt$N$r$p$salt$hash (base64). Format sama dipakai tools/pengguna.py
// (hashlib.scrypt) untuk membuat akun admin pertama dari server.
const N = 16384, R = 8, P = 1, PANJANG = 64;
export const SANDI_MIN = 10;

function turunkan(sandi: string, salt: Buffer, n: number, r: number, p: number) {
  return new Promise<Buffer>((ok, gagal) =>
    scrypt(sandi.normalize("NFKC"), salt, PANJANG, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? gagal(e) : ok(k))));
}

export async function hashSandi(sandi: string) {
  const salt = randomBytes(16);
  const k = await turunkan(sandi, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${k.toString("base64")}`;
}

// dipakai saat NIP tidak ditemukan agar waktu respons sama dengan NIP yang ada
const HASH_SEMU = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86) + "==";

export async function cocokSandi(sandi: string, hash: string | null | undefined) {
  const [alg, n, r, p, salt, k] = (hash || HASH_SEMU).split("$");
  if (alg !== "scrypt" || !salt || !k) return false;
  const harap = Buffer.from(k, "base64");
  const hasil = await turunkan(sandi, Buffer.from(salt, "base64"), Number(n), Number(r), Number(p));
  return !!hash && harap.length === hasil.length && timingSafeEqual(harap, hasil);
}

/** Kata sandi awal/reset yang mudah dibacakan: tanpa huruf/angka yang mirip (0/O, 1/l/I). */
export function sandiAcak(panjang = 12) {
  const abjad = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < panjang; i++) s += abjad[randomInt(abjad.length)];
  return s;
}

/** Aturan kata sandi baru; null bila memenuhi. */
export function cekSandiBaru(sandi: string, nip?: string | null) {
  if (sandi.length < SANDI_MIN) return `Kata sandi minimal ${SANDI_MIN} karakter.`;
  if (sandi.length > 128) return "Kata sandi maksimal 128 karakter.";
  if (!/[A-Za-z]/.test(sandi) || !/\d/.test(sandi)) return "Kata sandi harus memuat huruf dan angka.";
  if (nip && sandi.includes(nip)) return "Kata sandi tidak boleh memuat NIP.";
  return null;
}
