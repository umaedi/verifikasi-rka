import { createHash } from "node:crypto";
import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { PERAN_LABEL } from "@/lib/peran";

// Tanda tangan goresan kanvas (SignaturePad) dikirim sebagai data URL PNG.
// Bukan TTE tersertifikasi: integritasnya dijaga dengan SHA-256 gambar dan
// SHA-256 snapshot versi isian yang ditandatangani.
export const TandaTanganInput = z.object({
  png: z.string().max(400_000),
  titik: z.number().int().min(0).max(100_000), // jumlah titik goresan di klien
});
export type TandaTanganInput = z.infer<typeof TandaTanganInput>;

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MIN_TITIK = 15;
const MAKS_BYTE = 250_000;

export function sha256(data: Buffer | string) {
  return createHash("sha256").update(data).digest("hex");
}

/** Kembalikan buffer PNG, atau pesan galat untuk pengguna. */
export function bacaTandaTangan(t: TandaTanganInput | undefined): { png: Buffer } | { error: string } {
  if (!t) return { error: "Bubuhkan tanda tangan pada kotak tanda tangan terlebih dahulu." };
  if (t.titik < MIN_TITIK) return { error: "Tanda tangan terlalu pendek; ulangi tanda tangan." };
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(t.png);
  if (!m) return { error: "Format tanda tangan tidak dikenali (harus PNG)." };
  const png = Buffer.from(m[1], "base64");
  if (png.length > MAKS_BYTE) return { error: "Berkas tanda tangan terlalu besar." };
  if (png.length < 100 || !png.subarray(0, 8).equals(PNG_MAGIC)) return { error: "Berkas tanda tangan bukan PNG yang sah." };
  return { png };
}

/** JSON kanonik (kunci terurut) agar hash snapshot stabil setelah lewat jsonb. */
function kanonik(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(kanonik);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.keys(v).sort().map((k) => [k, kanonik((v as Record<string, unknown>)[k])]));
  }
  return v;
}

export function hashSnapshot(snapshot: Prisma.JsonValue) {
  return sha256(JSON.stringify(kanonik(snapshot)));
}

/** Hash isian saja (tanpa status & versi, yang berubah sepanjang alur): untuk mendeteksi perubahan isian. */
export function hashIsian(snapshot: unknown) {
  const { status: _s, versi: _v, ...isi } = JSON.parse(JSON.stringify(snapshot)) as Record<string, unknown>;
  void _s; void _v;
  return sha256(JSON.stringify(kanonik(isi as Prisma.JsonValue)));
}

type Tx = Prisma.TransactionClient;

/**
 * Identitas penandatangan: data akun lokal (nama, NIP, jabatan dari admin), dilengkapi data
 * pegawai SIAPTUBA (nama bergelar) bila NIP-nya ada. Akun SSO lama dicari lewat profiles.user_id;
 * akun tanpa keduanya (mis. login dev) memakai nama akun dan label peran.
 */
export async function identitasPemeriksa(tx: Tx, user: { nama: string; role: Role; siaptubaId: string | null; nip: string | null; jabatan: string | null }) {
  const p = user.nip ? await tx.pegawai.findUnique({ where: { nip: user.nip } })
    : user.siaptubaId ? await tx.pegawai.findFirst({ where: { siaptubaUserId: user.siaptubaId } }) : null;
  return {
    nama: p?.namaLengkap ?? user.nama,
    nip: user.nip ?? p?.nip ?? null,
    jabatan: user.jabatan ?? p?.jabatan ?? PERAN_LABEL[user.role],
  };
}
