import { createHash } from "node:crypto";
import QRCode from "qrcode";
import type { Role } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { PERAN_LABEL } from "@/lib/peran";

// Tanda tangan elektronik berupa QR (D56): penanda tangan mencentang pernyataan persetujuan, server
// membuat QR berisi tautan verifikasi /v/<id> (id acak UUID). Bukan TTE tersertifikasi BSrE: integritasnya
// dijaga SHA-256 snapshot versi isian yang ditandatangani, dicek ulang di halaman verifikasi.
// Tanda tangan goresan kanvas lama tetap tersimpan sebagai PNG di kolom yang sama.
export const PERNYATAAN_TTD = "Saya menyetujui isian PRA-RKA versi ini dan membubuhkan tanda tangan elektronik.";

export function sha256(data: Buffer | string) {
  return createHash("sha256").update(data).digest("hex");
}

/** Alamat dasar aplikasi untuk tautan di QR: APP_URL, atau asal permintaan. */
export function alamatApp(origin: string) {
  return (process.env.APP_URL || origin).replace(/\/$/, "");
}

export function urlVerifikasi(base: string, id: string) {
  return `${base}/v/${id}`;
}

/** PNG QR tanda tangan; isinya hanya tautan verifikasi agar QR kecil dan tetap terbaca saat dicetak. */
export function buatQrTandaTangan(base: string, id: string): Promise<Buffer> {
  return QRCode.toBuffer(urlVerifikasi(base, id), { type: "png", errorCorrectionLevel: "M", margin: 1, width: 300 });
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
