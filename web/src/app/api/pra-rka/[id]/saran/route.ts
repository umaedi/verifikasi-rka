import { NextResponse } from "next/server";
import { z } from "zod";
import { apiUser, bacaJson } from "@/lib/api";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { bisaEdit, REF_AKSES } from "@/lib/praRka";
import { GalatSaran, KOLOM_SARAN, lewatBatas, mintaSaran, saranAiAktif } from "@/lib/saranAi";
import { BULAN } from "@/lib/praRkaHitung";

const teks = (maks: number) => z.string().trim().max(maks).optional().catch(undefined);
const KODE_REK = /^5\.\d\.\d{2}\.\d{2}\.\d{3}\.\d{5}$/;

// Isian yang belum tersimpan dikirim dari formulir: hanya teks & kode, tanpa harga/alokasi/total.
const Minta = z.object({
  kolom: z.enum(KOLOM_SARAN),
  isian: z.object({
    sumberDanaKode: teks(40), lokasi: teks(500), waktuMulai: z.number().int().min(1).max(12).optional().catch(undefined),
    waktuSelesai: z.number().int().min(1).max(12).optional().catch(undefined), kelompokSasaran: teks(300),
    capaianTolokUkur: teks(300), capaianTarget: teks(60), keluaranTarget: z.number().nullable().optional().catch(undefined),
    hasilTolokUkur: teks(300), hasilTarget: teks(60), keterangan: teks(2000),
  }).default({}),
  baris: z.object({
    rekeningKode: z.string().regex(KODE_REK), kelompok: teks(300), uraian: teks(500), spesifikasi: teks(1000),
    satuan: z.array(z.string().max(40)).max(4).optional().catch(undefined),
  }).optional(),
  rincian: z.array(z.object({ rekeningKode: z.string().max(40), kelompok: teks(300), uraian: teks(500) })).max(80).default([]),
});

const kosong = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0);
const bersih = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => !kosong(v)));

// Usulan teks per kolom isian PRA-RKA (D51). Hanya untuk yang berhak mengubah PRA-RKA ini.
export async function POST(req: Request, ctx: RouteContext<"/api/pra-rka/[id]/saran">) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  if (!saranAiAktif()) return NextResponse.json({ message: "Asisten AI tidak diaktifkan." }, { status: 404 });
  const { id } = await ctx.params;
  const pra = await prisma.praRka.findUnique({
    where: { id },
    select: { ...REF_AKSES, tahun: true, subKegiatanKode: true, hierarki: true, keluaranTolokUkur: true, keluaranSatuan: true,
      skpd: { select: { nama: true } }, bidang: { select: { nama: true } } },
  });
  if (!pra || !bisaEdit(auth.user, pra)) return NextResponse.json({ message: "PRA-RKA tidak ditemukan atau tidak dapat diubah." }, { status: 404 });

  const body = await bacaJson(req);
  if (body.error) return body.error;
  const p = Minta.safeParse(body.data);
  if (!p.success) return NextResponse.json({ message: "Permintaan saran tidak valid." }, { status: 422 });
  const { kolom, isian, baris, rincian } = p.data;
  if (kolom === "rincian" && !baris) return NextResponse.json({ message: "Pilih kode rekening belanja dulu." }, { status: 422 });
  if (lewatBatas(auth.user.id)) return NextResponse.json({ message: "Terlalu banyak permintaan saran. Tunggu sebentar." }, { status: 429 });

  const kodeRek = [...new Set([baris?.rekeningKode, ...rincian.map((r) => r.rekeningKode)].filter((k): k is string => !!k && KODE_REK.test(k)))];
  const indukBaris = baris ? baris.rekeningKode.split(".").slice(0, 5).map((_, i, s) => s.slice(0, i + 1).join(".")).slice(1) : [];
  const [sub, sumberDana, rek] = await Promise.all([
    prisma.masterSubkegiatan.findUnique({ where: { kode: pra.subKegiatanKode }, select: { kinerja: true, indikator: true, satuan: true } }),
    isian.sumberDanaKode ? prisma.masterSumberPendanaan.findUnique({ where: { kode: isian.sumberDanaKode }, select: { uraian: true } }) : null,
    prisma.masterRekening.findMany({ where: { kode: { in: [...kodeRek, ...indukBaris] } }, select: { kode: true, uraian: true, keterangan: true } }),
  ]);
  const namaRek = new Map(rek.map((r) => [r.kode, r]));
  if (baris && !namaRek.has(baris.rekeningKode)) return NextResponse.json({ message: "Kode rekening tidak ditemukan di master." }, { status: 422 });

  const konteks = bersih({
    tahunAnggaran: pra.tahun,
    perangkatDaerah: pra.skpd.nama,
    bidang: pra.bidang?.nama,
    klasifikasi: (pra.hierarki as { label: string; kode: string; uraian: string }[]).map((h) => `${h.label}: ${h.kode} ${h.uraian}`),
    kinerjaSubKegiatan: sub?.kinerja,
    indikatorKeluaran: bersih({ tolokUkur: pra.keluaranTolokUkur || sub?.indikator, target: isian.keluaranTarget, satuan: pra.keluaranSatuan || sub?.satuan }),
    sumberPendanaan: sumberDana?.uraian,
    waktuPelaksanaan: isian.waktuMulai && isian.waktuSelesai ? `${BULAN[isian.waktuMulai - 1]} s.d. ${BULAN[isian.waktuSelesai - 1]}` : undefined,
    isianSaatIni: bersih({
      lokasi: isian.lokasi, kelompokSasaran: isian.kelompokSasaran,
      capaianProgram: bersih({ tolokUkur: isian.capaianTolokUkur, target: isian.capaianTarget }),
      hasil: bersih({ tolokUkur: isian.hasilTolokUkur, target: isian.hasilTarget }),
      keterangan: isian.keterangan,
    }),
    rincianLain: rincian
      .filter((r) => r.uraian)
      .map((r) => bersih({ rekening: `${r.rekeningKode} ${namaRek.get(r.rekeningKode)?.uraian ?? ""}`.trim(), kelompok: r.kelompok, uraian: r.uraian })),
    baris: baris && bersih({
      rekening: `${baris.rekeningKode} ${namaRek.get(baris.rekeningKode)!.uraian}`,
      keteranganRekening: namaRek.get(baris.rekeningKode)!.keterangan,
      indukRekening: indukBaris.map((k) => namaRek.get(k)).filter(Boolean).map((r) => `${r!.kode} ${r!.uraian}`),
      isianPengguna: bersih({ kelompok: baris.kelompok, uraian: baris.uraian, spesifikasi: baris.spesifikasi, satuan: baris.satuan?.filter(Boolean) }),
    }),
  });

  try {
    const h = await mintaSaran(kolom, konteks);
    await audit(auth.user.id, "saran_ai", "pra_rka", id, { kolom, model: h.model, ms: h.ms, token: h.token });
    return NextResponse.json({ saran: h.saran });
  } catch (e) {
    if (e instanceof GalatSaran) return NextResponse.json({ message: e.message }, { status: 502 });
    throw e;
  }
}
