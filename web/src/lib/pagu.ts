import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./db";
import { rupiah } from "./format";

// Pagu (D45): BAPPERIDA menetapkan pagu SKPD per tahun; Kepala SKPD membaginya ke bidang
// (total <= pagu SKPD); total PRA-RKA sebidang (semua status, termasuk draft) <= pagu bidang.
// Total di bawah pagu diperbolehkan.

type Tx = Prisma.TransactionClient | typeof prisma;

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);

/** Pagu SKPD, pembagian per bidang, dan pemakaian (total PRA-RKA) untuk satu SKPD & tahun. */
export async function ringkasPagu(tahun: number, skpdId: number, tx: Tx = prisma) {
  const [pagu, bidang, pakai] = await Promise.all([
    tx.paguSkpd.findUnique({ where: { tahun_skpdId: { tahun, skpdId } } }),
    tx.bidang.findMany({
      where: { skpdId },
      orderBy: [{ aktif: "desc" }, { urutan: "asc" }, { nama: "asc" }],
      include: { pagu: { where: { tahun } } },
    }),
    tx.praRka.groupBy({ by: ["bidangId"], where: { tahun, skpdId }, _sum: { totalAnggaran: true }, _count: { _all: true } }),
  ]);
  const pakaiPer = new Map(pakai.map((p) => [p.bidangId, { total: n(p._sum.totalAnggaran), jumlah: p._count._all }]));
  const baris = bidang.map((b) => ({
    id: b.id, nama: b.nama, aktif: b.aktif,
    pagu: b.pagu[0] ? n(b.pagu[0].nilai) : null,
    terpakai: pakaiPer.get(b.id)?.total ?? 0,
    jumlahPraRka: pakaiPer.get(b.id)?.jumlah ?? 0,
  }));
  return {
    paguSkpd: pagu ? n(pagu.nilai) : null,
    catatan: pagu?.catatan ?? null,
    diperbarui: pagu?.updatedAt ?? null,
    bidang: baris,
    teralokasi: baris.reduce((s, b) => s + (b.pagu ?? 0), 0),
    terpakai: pakai.reduce((s, p) => s + n(p._sum.totalAnggaran), 0),
    // PRA-RKA lama tanpa bidang: dihitung ke SKPD, tidak ke bidang mana pun
    terpakaiTanpaBidang: pakaiPer.get(null)?.total ?? 0,
  };
}

export type InfoPagu = {
  bidangNama: string | null;
  paguBidang: number | null;
  terpakaiBidangLain: number; // PRA-RKA lain di bidang yang sama
  paguSkpd: number | null;
  terpakaiSkpdLain: number; // PRA-RKA lain di SKPD yang sama
};

/** Pagu yang berlaku untuk satu PRA-RKA, tanpa menghitung PRA-RKA itu sendiri (UI menambahkan total isian). */
export async function infoPagu(p: { id: string; tahun: number; skpdId: number; bidangId: number | null }, tx: Tx = prisma): Promise<InfoPagu> {
  const [paguSkpd, paguBidang, bidang, lainSkpd, lainBidang] = await Promise.all([
    tx.paguSkpd.findUnique({ where: { tahun_skpdId: { tahun: p.tahun, skpdId: p.skpdId } } }),
    p.bidangId ? tx.paguBidang.findUnique({ where: { tahun_bidangId: { tahun: p.tahun, bidangId: p.bidangId } } }) : null,
    p.bidangId ? tx.bidang.findUnique({ where: { id: p.bidangId }, select: { nama: true } }) : null,
    tx.praRka.aggregate({ where: { tahun: p.tahun, skpdId: p.skpdId, id: { not: p.id } }, _sum: { totalAnggaran: true } }),
    p.bidangId
      ? tx.praRka.aggregate({ where: { tahun: p.tahun, bidangId: p.bidangId, id: { not: p.id } }, _sum: { totalAnggaran: true } })
      : null,
  ]);
  return {
    bidangNama: bidang?.nama ?? null,
    paguBidang: paguBidang ? n(paguBidang.nilai) : null,
    terpakaiBidangLain: n(lainBidang?._sum.totalAnggaran),
    paguSkpd: paguSkpd ? n(paguSkpd.nilai) : null,
    terpakaiSkpdLain: n(lainSkpd._sum.totalAnggaran),
  };
}

/** Pesan galat bila total PRA-RKA melampaui pagu (dipakai saat ajukan); null bila memenuhi. */
export function cekPagu(info: InfoPagu, total: number): string | null {
  if (info.paguSkpd == null) return "Pagu SKPD belum ditetapkan BAPPERIDA.";
  if (info.bidangNama && info.paguBidang == null) return `Pagu ${info.bidangNama} belum dibagi Kepala SKPD.`;
  if (info.paguBidang != null && info.terpakaiBidangLain + total > info.paguBidang) {
    return `Total PRA-RKA ${info.bidangNama} ${rupiah(info.terpakaiBidangLain + total)} melebihi pagu bidang ${rupiah(info.paguBidang)} `
      + `(lebih ${rupiah(info.terpakaiBidangLain + total - info.paguBidang)}). Kurangi rincian atau minta Kepala SKPD menambah pagu bidang.`;
  }
  if (info.terpakaiSkpdLain + total > info.paguSkpd) {
    return `Total PRA-RKA SKPD ${rupiah(info.terpakaiSkpdLain + total)} melebihi pagu SKPD ${rupiah(info.paguSkpd)}.`;
  }
  return null;
}
