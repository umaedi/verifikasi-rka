import "server-only";
import mysql from "mysql2/promise";

// Kueri langsung (hanya SELECT) ke database SIAPTUBA (SIAPTUBA_DB_URL) untuk data pegawai
// berdasarkan NIP: mengisi form akun dan menautkan akun ke users.id SIAPTUBA (penerima notifikasi).
// Menggantikan salinan berkala tabel profiles (tools/sinkron_siaptuba.py, dihapus).

export type PegawaiSiaptuba = {
  nip: string;
  namaLengkap: string;
  jabatan: string | null;
  pangkat: string | null;
  golongan: string | null;
  skpdNama: string | null;
  userId: string | null; // profiles.user_id = users.id SIAPTUBA
};

let pool: mysql.Pool | null = null;

function koneksi() {
  const url = process.env.SIAPTUBA_DB_URL;
  if (!url) return null;
  if (!pool) {
    const u = new URL(url);
    if (u.protocol !== "mysql:") throw new Error("SIAPTUBA_DB_URL harus berformat mysql://user:pass@host:3306/nama_db");
    pool = mysql.createPool({
      host: u.hostname, port: Number(u.port || 3306),
      user: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
      database: u.pathname.replace(/^\//, ""),
      connectionLimit: 3, connectTimeout: 5000, charset: "utf8mb4",
    });
  }
  return pool;
}

const bersih = (v: unknown) => {
  const t = typeof v === "string" ? v.replace(/_x000D_|\r/g, "").trim() : v == null ? "" : String(v).trim();
  return t || null;
};

/**
 * Cari pegawai SIAPTUBA berdasarkan NIP. null bila tidak ada; melempar bila SIAPTUBA_DB_URL kosong
 * atau database tidak dapat dihubungi (pemanggil menampilkan pesan / mengabaikan).
 */
export async function cariPegawaiSiaptuba(nip: string): Promise<PegawaiSiaptuba | null> {
  const db = koneksi();
  if (!db) throw new Error("SIAPTUBA_DB_URL belum diisi.");
  const angka = nip.replace(/\D/g, "");
  if (!angka) return null;
  const [rows] = await db.query<mysql.RowDataPacket[]>(
    "SELECT nip, nama, namalengkap, gelardepan, gelarbelakang, jabatannama, pangkat, golruangnama, skpdnama, user_id "
      + "FROM profiles WHERE REPLACE(nip, ' ', '') = ? LIMIT 1",
    [angka],
  );
  const p = rows[0];
  if (!p) return null;
  const nama = bersih(p.namalengkap) ?? [p.gelardepan, p.nama, p.gelarbelakang].map(bersih).filter(Boolean).join(" ");
  return {
    nip: angka,
    namaLengkap: nama,
    jabatan: bersih(p.jabatannama),
    pangkat: bersih(p.pangkat),
    golongan: bersih(p.golruangnama),
    skpdNama: bersih(p.skpdnama),
    userId: p.user_id == null ? null : String(p.user_id),
  };
}

/**
 * Tautkan akun aplikasi ke users.id SIAPTUBA lewat NIP (kolom users.siaptuba_id), agar notifikasi
 * sampai ke akun SIAPTUBA-nya. Tidak menimpa tautan yang sudah ada dan tidak memakai ID yang sudah
 * dipakai akun lain. Mengembalikan data pegawai (atau null) untuk ditampilkan pemanggil.
 */
export async function tautkanSiaptuba(userId: string, nip: string) {
  const { prisma } = await import("./db");
  const p = await cariPegawaiSiaptuba(nip);
  if (!p?.userId) return { pegawai: p, tertaut: false as const };
  const kini = await prisma.user.findUnique({ where: { id: userId }, select: { siaptubaId: true } });
  if (kini?.siaptubaId && !kini.siaptubaId.startsWith("dev-")) return { pegawai: p, tertaut: kini.siaptubaId === p.userId };
  const dipakai = await prisma.user.findFirst({ where: { siaptubaId: p.userId, NOT: { id: userId } }, select: { id: true } });
  if (dipakai) return { pegawai: p, tertaut: false as const };
  await prisma.user.update({ where: { id: userId }, data: { siaptubaId: p.userId } });
  return { pegawai: p, tertaut: true as const };
}
