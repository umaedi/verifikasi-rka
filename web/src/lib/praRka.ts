import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { PraRkaStatus, Role } from "@/generated/prisma/enums";
import type { CurrentUser } from "./auth";
import { prisma } from "./db";

import { TAHUN_PRA_RKA } from "./tahun";

export { TAHUN_PRA_RKA };

export const STATUS_PRA_RKA: Record<PraRkaStatus, { label: string; tone: "secondary" | "info" | "warning" | "success" | "danger" | "primary" }> = {
  DRAFT: { label: "Draft", tone: "secondary" },
  DIAJUKAN_KABID: { label: "Menunggu Kepala Bidang", tone: "info" },
  DIAJUKAN_KADIS: { label: "Menunggu Kepala SKPD", tone: "info" },
  DIAJUKAN_BAPPERIDA: { label: "Diperiksa BAPPERIDA", tone: "info" },
  DIAJUKAN_BPKAD: { label: "Diperiksa BPKAD", tone: "warning" },
  REVISI: { label: "Perlu revisi", tone: "danger" },
  DISETUJUI: { label: "Disetujui", tone: "success" },
};

export type NamaTahap = "KEPALA_BIDANG" | "KEPALA_SKPD" | "BAPPERIDA" | "BPKAD";

/**
 * Tahap persetujuan (D44): operator bidang -> Kepala Bidang -> Kepala SKPD -> BAPPERIDA -> BPKAD.
 * nama = kolom tahap tanda tangan & catatan. Lanjutan dari Kepala SKPD ditentukan saat setujui:
 * ke BPKAD bila revisi terakhir berasal dari BPKAD (D33), selain itu BAPPERIDA.
 */
export const TAHAP: Partial<Record<PraRkaStatus, { nama: NamaTahap; label: string; peran: Role; lanjut: PraRkaStatus }>> = {
  DIAJUKAN_KABID: { nama: "KEPALA_BIDANG", label: "Kepala Bidang", peran: "kepala_bidang", lanjut: "DIAJUKAN_KADIS" },
  DIAJUKAN_KADIS: { nama: "KEPALA_SKPD", label: "Kepala SKPD", peran: "kepala_skpd", lanjut: "DIAJUKAN_BAPPERIDA" },
  DIAJUKAN_BAPPERIDA: { nama: "BAPPERIDA", label: "BAPPERIDA", peran: "verifikator_bapperida", lanjut: "DIAJUKAN_BPKAD" },
  DIAJUKAN_BPKAD: { nama: "BPKAD", label: "BPKAD", peran: "verifikator_bpkad", lanjut: "DISETUJUI" },
};

/** Kolom PRA-RKA yang dibutuhkan pemeriksaan hak akses (spread ke select Prisma). */
export const REF_AKSES = { tahun: true, skpdId: true, status: true, bidangId: true, dibuatOlehId: true, sampaiPemeriksaAt: true } as const;

type PraRef = { tahun: number; skpdId: number; status: PraRkaStatus; bidangId: number | null; dibuatOlehId: string; sampaiPemeriksaAt: Date | string | null };

/** PRA-RKA milik bidang pengguna. PRA-RKA lama tanpa bidang hanya milik pembuatnya. */
function sebidang(user: CurrentUser, p: PraRef) {
  if (user.skpdId !== p.skpdId) return false;
  return p.bidangId == null ? p.dibuatOlehId === user.id : p.bidangId === user.bidangId;
}

/** PRA-RKA tahun berjalan; tahun lain arsip yang hanya dapat dilihat (D57). */
export function tahunBerjalan(p: { tahun: number }) {
  return p.tahun === TAHUN_PRA_RKA;
}

/** Tanggapan seragam bila PRA-RKA arsip diubah atau diproses. */
export function pesanArsip(tahun: number) {
  return `PRA-RKA Tahun Anggaran ${tahun} sudah menjadi arsip dan hanya dapat dilihat. Penyusunan berjalan untuk tahun ${TAHUN_PRA_RKA}.`;
}

export function bisaLihat(user: CurrentUser, p: PraRef) {
  if (user.role === "operator_skpd" || user.role === "kepala_bidang") return sebidang(user, p);
  if (user.role === "kepala_skpd") return user.skpdId === p.skpdId;
  // pemeriksa melihat PRA-RKA sejak diteruskan Kepala SKPD; admin melihat semua
  return user.role === "admin" || p.sampaiPemeriksaAt != null;
}

/** Penyusun PRA-RKA: operator bidang, atau Kepala Bidang (bidang tanpa operator menyusun sendiri; D55). */
export function penyusun(role: string) {
  return role === "operator_skpd" || role === "kepala_bidang";
}

export function bisaEdit(user: CurrentUser, p: PraRef) {
  if (!tahunBerjalan(p)) return false;
  if (user.role === "operator_skpd") return sebidang(user, p) && (p.status === "DRAFT" || p.status === "REVISI");
  // Kepala Bidang menyusun/mengubah PRA-RKA bidangnya, juga saat menunggu persetujuannya (D55)
  if (user.role === "kepala_bidang") return sebidang(user, p) && ["DRAFT", "REVISI", "DIAJUKAN_KABID"].includes(p.status);
  // Kepala SKPD dapat mengubah PRA-RKA bidang sebelum/sesaat memutuskannya (D48); tidak saat di Kepala Bidang
  if (user.role === "kepala_skpd") return user.skpdId === p.skpdId && ["DRAFT", "REVISI", "DIAJUKAN_KADIS"].includes(p.status);
  return false;
}

/** Mengajukan Draft/Perlu revisi: operator atau Kepala Bidang di bidangnya. Pengajuan Kepala Bidang
 *  langsung ke Kepala SKPD dengan tanda tangannya (D55). */
export function bisaAjukan(user: CurrentUser, p: PraRef) {
  return tahunBerjalan(p) && penyusun(user.role) && sebidang(user, p) && (p.status === "DRAFT" || p.status === "REVISI");
}

/** Hanya PRA-RKA berstatus Draft (belum pernah diajukan) yang dapat dihapus: oleh operator atau
 *  Kepala Bidang di bidangnya, atau Kepala SKPD-nya (D52, D55). Status lain tidak dapat dihapus siapa pun. */
export function bisaHapus(user: CurrentUser, p: PraRef) {
  if (!tahunBerjalan(p) || p.status !== "DRAFT") return false;
  if (penyusun(user.role)) return sebidang(user, p);
  return user.role === "kepala_skpd" && user.skpdId === p.skpdId;
}

/** Penyusun di bidang pemilik (operator atau Kepala Bidang): boleh mengunggah cetakan SIPD untuk pencocokan. */
export function milikOperator(user: CurrentUser, p: PraRef) {
  return tahunBerjalan(p) && penyusun(user.role) && sebidang(user, p);
}

/** Berwenang menyetujui/mengembalikan pada tahap berjalan. Tahap internal SKPD hanya oleh pejabatnya. */
export function bisaPeriksa(user: CurrentUser, p: PraRef) {
  const t = TAHAP[p.status];
  if (!t || !tahunBerjalan(p)) return false;
  if (t.peran === "kepala_bidang") return user.role === "kepala_bidang" && sebidang(user, p);
  if (t.peran === "kepala_skpd") return user.role === "kepala_skpd" && user.skpdId === p.skpdId;
  return user.role === t.peran || user.role === "admin";
}

/** Filter daftar PRA-RKA sesuai peran (sama dengan bisaLihat). */
export function lingkupDaftar(user: CurrentUser): Prisma.PraRkaWhereInput {
  if (user.role === "operator_skpd" || user.role === "kepala_bidang") {
    return {
      skpdId: user.skpdId ?? -1,
      OR: [{ bidangId: user.bidangId ?? -1 }, { bidangId: null, dibuatOlehId: user.id }],
    };
  }
  if (user.role === "kepala_skpd") return { skpdId: user.skpdId ?? -1 };
  if (user.role === "admin") return {};
  return { sampaiPemeriksaAt: { not: null } };
}

// ------------------------------------------------------------------ kode & master

/** Bidang urusan SKPD dari kode SIPD 2.16.2.20.2.21.17.0000 -> ["2.16", "2.20", "2.21"]. */
export function bidangSkpd(kodeSkpd: string): string[] {
  const s = kodeSkpd.split(".");
  return [0, 2, 4].map((i) => `${s[i]}.${s[i + 1]}`).filter((b) => !/^0\.0+$/.test(b) && !b.includes("undefined"));
}

/** Kode lintas urusan X.XX.01... dipakai SKPD dengan bidang utamanya: 2.16.01... */
export function kodeKonkret(kodeMaster: string, kodeSkpd: string) {
  const utama = bidangSkpd(kodeSkpd)[0];
  if (!kodeMaster.startsWith("X.XX.")) return kodeMaster;
  if (!utama) throw new Error(`SKPD berkode ${kodeSkpd} tidak memiliki bidang urusan; kode ${kodeMaster} tidak dapat dipakai.`);
  return `${utama}.${kodeMaster.slice(5)}`;
}

export function kodeWildcard(kode: string) {
  const s = kode.split(".");
  return s.length >= 3 ? `X.XX.${s.slice(2).join(".")}` : null;
}

/** Sub kegiatan master (aktif) untuk kode konkret, mencoba padanan X.XX. */
export async function subKegiatanMaster(kode: string) {
  const persis = await prisma.masterSubkegiatan.findUnique({ where: { kode } });
  if (persis) return persis;
  const w = kodeWildcard(kode);
  return w ? prisma.masterSubkegiatan.findUnique({ where: { kode: w } }) : null;
}

/** Rantai urusan..sub kegiatan {kode, uraian} untuk kode konkret sub kegiatan. */
export async function hierarkiSubKegiatan(kode: string) {
  const s = kode.split(".");
  const level = [
    { label: "Urusan Pemerintahan", kode: s[0] },
    { label: "Bidang Urusan", kode: s.slice(0, 2).join(".") },
    { label: "Program", kode: s.slice(0, 3).join(".") },
    { label: "Kegiatan", kode: s.slice(0, 5).join(".") },
  ];
  const out: { label: string; kode: string; uraian: string }[] = [];
  for (const l of level) {
    let h = await prisma.masterHierarki.findUnique({ where: { kode: l.kode } });
    const w = kodeWildcard(l.kode);
    if (!h && w) h = await prisma.masterHierarki.findUnique({ where: { kode: w } });
    if (!h) throw new Error(`Kode ${l.label.toLowerCase()} ${l.kode} tidak ada di master hierarki Kepmendagri.`);
    out.push({ ...l, uraian: h.uraian });
  }
  const sk = await subKegiatanMaster(kode);
  if (!sk) throw new Error(`Sub kegiatan ${kode} tidak ada di master Kepmendagri.`);
  out.push({ label: "Sub Kegiatan", kode, uraian: sk.uraian });
  return out;
}

// hitungan dipakai bersama browser: lihat praRkaHitung.ts
export { jumlahDari, satuanDari, volumeDari, type Faktor } from "./praRkaHitung";
