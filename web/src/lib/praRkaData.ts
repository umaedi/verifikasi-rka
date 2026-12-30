import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./db";
import type { Faktor } from "./praRkaHitung";

type Tx = Prisma.TransactionClient | typeof prisma;

export type RincianView = {
  id: string;
  rekeningKode: string;
  rekeningUraian: string;
  kelompok: string | null;
  subKelompok: string | null;
  uraian: string;
  spesifikasi: string | null;
  koefisien: Faktor[];
  volume: number;
  satuan: string;
  harga: number;
  ppnPersen: number;
  jumlah: number;
};

/** Isian PRA-RKA dalam bentuk JSON (BigInt/Decimal -> number) untuk UI & snapshot versi. */
export async function muatPraRka(id: string, tx: Tx = prisma) {
  const p = await tx.praRka.findUnique({
    where: { id },
    include: { skpd: true, bidang: { select: { id: true, nama: true } }, rincian: { orderBy: { urutan: "asc" } } },
  });
  if (!p) return null;
  const kodeRek = [...new Set(p.rincian.map((r) => r.rekeningKode))];
  const [rek, sd, ttd] = await Promise.all([
    tx.masterRekening.findMany({ where: { kode: { in: kodeRek } }, select: { kode: true, uraian: true } }),
    p.sumberDanaKode ? tx.masterSumberPendanaan.findUnique({ where: { kode: p.sumberDanaKode }, select: { uraian: true } }) : null,
    p.penandatanganNip ? tx.pegawai.findUnique({ where: { nip: p.penandatanganNip } }) : null,
  ]);
  const namaRek = Object.fromEntries(rek.map((r) => [r.kode, r.uraian]));
  return {
    id: p.id, tahun: p.tahun, status: p.status, versi: p.versi, updatedAt: p.updatedAt.toISOString(),
    skpd: { id: p.skpd.id, kode: p.skpd.kode, nama: p.skpd.nama, kodeDummy: p.skpd.kodeDummy },
    bidang: p.bidang,
    // untuk bisaLihat/bisaEdit (lib/praRka.ts)
    ref: { tahun: p.tahun, skpdId: p.skpdId, status: p.status, bidangId: p.bidangId, dibuatOlehId: p.dibuatOlehId, sampaiPemeriksaAt: p.sampaiPemeriksaAt?.toISOString() ?? null },
    subKegiatanKode: p.subKegiatanKode,
    hierarki: p.hierarki as { label: string; kode: string; uraian: string }[],
    sumberDanaKode: p.sumberDanaKode, sumberDanaUraian: sd?.uraian ?? null,
    lokasi: p.lokasi, waktuMulai: p.waktuMulai, waktuSelesai: p.waktuSelesai, kelompokSasaran: p.kelompokSasaran,
    alokasiSebelum: p.alokasiSebelum == null ? null : Number(p.alokasiSebelum),
    alokasiBerikut: p.alokasiBerikut == null ? null : Number(p.alokasiBerikut),
    capaianTolokUkur: p.capaianTolokUkur, capaianTarget: p.capaianTarget,
    keluaranTolokUkur: p.keluaranTolokUkur, keluaranSatuan: p.keluaranSatuan,
    keluaranTarget: p.keluaranTarget == null ? null : Number(p.keluaranTarget),
    hasilTolokUkur: p.hasilTolokUkur, hasilTarget: p.hasilTarget,
    keterangan: p.keterangan,
    penandatanganNip: p.penandatanganNip,
    penandatangan: ttd ? { nip: ttd.nip, namaLengkap: ttd.namaLengkap, jabatan: ttd.jabatan, pangkat: ttd.pangkat, golongan: ttd.golongan } : null,
    totalAnggaran: Number(p.totalAnggaran),
    pracekStatus: p.pracekStatus,
    pracek: p.pracek as PracekView | null,
    rincian: p.rincian.map<RincianView>((r) => ({
      id: r.id, rekeningKode: r.rekeningKode, rekeningUraian: namaRek[r.rekeningKode] ?? "",
      kelompok: r.kelompok, subKelompok: r.subKelompok, uraian: r.uraian, spesifikasi: r.spesifikasi,
      koefisien: r.koefisien as Faktor[], volume: Number(r.volume), satuan: r.satuan,
      harga: Number(r.harga), ppnPersen: Number(r.ppnPersen), jumlah: Number(r.jumlah),
    })),
  };
}

export type PraRkaView = NonNullable<Awaited<ReturnType<typeof muatPraRka>>>;

export type PracekView = {
  versi_mesin: string;
  skor: number;
  jumlah: { E: number; W: number; I: number };
  cakupan: Record<string, string>;
  // kolom: tujuan di form (src/lib/sorotKolom.ts); kosong pada hasil pra-cek lama
  temuan: { rule_id: string; severity: "E" | "W" | "I"; pesan: string; baris: string; kolom?: string; kode: string; diharapkan: string; aktual: string; rujukan: string }[];
};

/** Snapshot isian saat diajukan (tanpa status pra-cek) untuk riwayat versi. */
export async function snapshotPraRka(id: string, tx: Tx = prisma) {
  const v = await muatPraRka(id, tx);
  if (!v) throw new Error(`PRA-RKA ${id} tidak ditemukan saat membuat snapshot.`);
  // ref hanya untuk pemeriksaan akses; bidang ikut tercatat sebagai bagian isian
  const { pracek: _p, pracekStatus: _s, updatedAt: _u, ref: _r, ...isi } = v;
  void _p; void _s; void _u; void _r;
  return isi as unknown as Prisma.InputJsonValue;
}
