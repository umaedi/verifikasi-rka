import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./db";
import { rupiah } from "./format";

// Pagu (D45, direvisi D48): BAPPERIDA menetapkan pagu SKPD per tahun. Bidang bebas menyusun
// PRA-RKA tanpa pembagian pagu; Kepala SKPD memantau total dan dapat mengubah/menghapus PRA-RKA
// bidang. Angka pagu di lingkungan SKPD hanya terlihat oleh Kepala SKPD.
//   diteruskan = PRA-RKA yang sudah pernah diteruskan Kepala SKPD ke pemeriksa (mengikat pagu)
//   proses     = PRA-RKA yang masih di lingkungan SKPD (draft, Kepala Bidang, menunggu Kepala SKPD)
// Batas: saat Kepala SKPD menyetujui, diteruskan (lain) + PRA-RKA ini <= pagu SKPD.

type Tx = Prisma.TransactionClient | typeof prisma;

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);

/** Pagu SKPD dan pemakaiannya (diteruskan / dalam proses), total dan per bidang. */
export async function ringkasPagu(tahun: number, skpdId: number, tx: Tx = prisma) {
  const [pagu, bidang, pakai] = await Promise.all([
    tx.paguSkpd.findUnique({ where: { tahun_skpdId: { tahun, skpdId } } }),
    tx.bidang.findMany({ where: { skpdId }, orderBy: [{ aktif: "desc" }, { urutan: "asc" }, { nama: "asc" }], select: { id: true, nama: true, aktif: true } }),
    tx.praRka.findMany({ where: { tahun, skpdId }, select: { bidangId: true, totalAnggaran: true, sampaiPemeriksaAt: true } }),
  ]);
  const per = new Map<number | null, { diteruskan: number; proses: number; jumlah: number }>();
  for (const p of pakai) {
    const x = per.get(p.bidangId) ?? { diteruskan: 0, proses: 0, jumlah: 0 };
    if (p.sampaiPemeriksaAt) x.diteruskan += n(p.totalAnggaran);
    else x.proses += n(p.totalAnggaran);
    x.jumlah += 1;
    per.set(p.bidangId, x);
  }
  const kosong = { diteruskan: 0, proses: 0, jumlah: 0 };
  const diteruskan = [...per.values()].reduce((s, x) => s + x.diteruskan, 0);
  const proses = [...per.values()].reduce((s, x) => s + x.proses, 0);
  return {
    paguSkpd: pagu ? n(pagu.nilai) : null,
    catatan: pagu?.catatan ?? null,
    diperbarui: pagu?.updatedAt ?? null,
    diteruskan,
    proses,
    jumlah: pakai.length,
    bidang: bidang.map((b) => ({ ...b, ...(per.get(b.id) ?? kosong) })),
    // PRA-RKA lama tanpa bidang
    tanpaBidang: per.get(null) ?? kosong,
  };
}

export type InfoPagu = {
  paguSkpd: number | null;
  diteruskanLain: number; // PRA-RKA lain SKPD ini yang sudah diteruskan ke pemeriksa
  prosesLain: number; // PRA-RKA lain yang masih di lingkungan SKPD
};

/** Pagu SKPD untuk satu PRA-RKA, tanpa menghitung PRA-RKA itu sendiri (UI menambahkan total isian). */
export async function infoPagu(p: { id: string; tahun: number; skpdId: number }, tx: Tx = prisma): Promise<InfoPagu> {
  const [pagu, lain] = await Promise.all([
    tx.paguSkpd.findUnique({ where: { tahun_skpdId: { tahun: p.tahun, skpdId: p.skpdId } } }),
    tx.praRka.findMany({ where: { tahun: p.tahun, skpdId: p.skpdId, id: { not: p.id } }, select: { totalAnggaran: true, sampaiPemeriksaAt: true } }),
  ]);
  return {
    paguSkpd: pagu ? n(pagu.nilai) : null,
    diteruskanLain: lain.filter((x) => x.sampaiPemeriksaAt).reduce((s, x) => s + n(x.totalAnggaran), 0),
    prosesLain: lain.filter((x) => !x.sampaiPemeriksaAt).reduce((s, x) => s + n(x.totalAnggaran), 0),
  };
}

/** Pesan galat bila PRA-RKA ini membuat total yang diteruskan melampaui pagu SKPD; null bila memenuhi. */
export function cekPagu(info: InfoPagu, total: number): string | null {
  if (info.paguSkpd == null) return "Pagu SKPD belum ditetapkan BAPPERIDA.";
  const jadi = info.diteruskanLain + total;
  if (jadi > info.paguSkpd) {
    return `Total PRA-RKA yang diteruskan akan menjadi ${rupiah(jadi)}, melebihi pagu SKPD ${rupiah(info.paguSkpd)} `
      + `(lebih ${rupiah(jadi - info.paguSkpd)}). Kurangi rincian PRA-RKA ini atau PRA-RKA lain sebelum menyetujui.`;
  }
  return null;
}
