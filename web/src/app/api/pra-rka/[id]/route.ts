import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { apiUser, bacaJson } from "@/lib/api";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rupiah as formatRupiah } from "@/lib/format";
import { antrekanNotifikasiHapus } from "@/lib/notifikasi";
import { bisaEdit, bisaHapus, bisaLihat, jumlahDari, pesanArsip, satuanDari, tahunBerjalan, volumeDari } from "@/lib/praRka";
import { snapshotPraRka } from "@/lib/praRkaData";

const teks = (maks: number) => z.string().trim().max(maks).nullable().optional().transform((v) => v || null);
const rupiah = z.coerce.number().int().min(0).max(1e15);

const Rincian = z.object({
  id: z.uuid().optional(), // baris lama dipertahankan agar catatan pemeriksa per baris tetap tertaut
  rekeningKode: z.string().regex(/^5\.\d\.\d{2}\.\d{2}\.\d{3}\.\d{5}$/, "Kode rekening harus sub rincian objek belanja (akun 5)."),
  kelompok: teks(300), subKelompok: teks(300),
  uraian: z.string().trim().min(1, "Uraian item wajib diisi.").max(500),
  spesifikasi: teks(1000),
  koefisien: z.array(z.object({ volume: z.coerce.number().positive("Volume harus lebih dari 0."), satuan: z.string().trim().min(1, "Satuan koefisien wajib diisi.").max(40) })).min(1).max(4),
  harga: rupiah,
  ppnPersen: z.coerce.number().refine((v) => [0, 11, 12].includes(v), "PPN harus 0%, 11%, atau 12%."),
});

const Simpan = z.object({
  sumberDanaKode: teks(40), lokasi: teks(500),
  waktuMulai: z.coerce.number().int().min(1).max(12), waktuSelesai: z.coerce.number().int().min(1).max(12),
  kelompokSasaran: teks(300),
  alokasiSebelum: rupiah.nullable().optional(), alokasiBerikut: rupiah.nullable().optional(),
  capaianTolokUkur: teks(500), capaianTarget: teks(100),
  keluaranTarget: z.coerce.number().min(0).nullable().optional(),
  hasilTolokUkur: teks(500), hasilTarget: teks(100),
  keterangan: teks(1000), penandatanganNip: teks(20),
  rincian: z.array(Rincian).max(500),
}).refine((d) => d.waktuSelesai >= d.waktuMulai, "Bulan selesai tidak boleh sebelum bulan mulai.");

// Simpan seluruh isian PRA-RKA (draft/revisi; Kepala SKPD juga saat menunggu persetujuannya).
// Volume, jumlah, dan total dihitung ulang di server.
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/pra-rka/[id]">) {
  const auth = await apiUser(["operator_skpd", "kepala_bidang", "kepala_skpd"]);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const pra = await prisma.praRka.findUnique({ where: { id } });
  if (!pra) return NextResponse.json({ message: "PRA-RKA tidak ditemukan." }, { status: 404 });
  if (!tahunBerjalan(pra) && bisaLihat(auth.user, pra)) return NextResponse.json({ message: pesanArsip(pra.tahun) }, { status: 409 });
  if (!bisaEdit(auth.user, pra)) {
    return NextResponse.json({ message: "PRA-RKA hanya dapat diubah oleh operator bidangnya (Draft/Perlu revisi), Kepala Bidang (Draft/Perlu revisi/Menunggu Kepala Bidang), atau Kepala SKPD (Draft/Perlu revisi/Menunggu Kepala SKPD)." }, { status: 403 });
  }
  const body = await bacaJson(req);
  if (body.error) return body.error;
  const p = Simpan.safeParse(body.data);
  if (!p.success) return NextResponse.json({ message: p.error.issues.map((i) => i.message).join(" ") }, { status: 422 });
  const d = p.data;

  // kode yang dipilih harus ada di master Kepmendagri / data SKPD
  const kodeRek = [...new Set(d.rincian.map((r) => r.rekeningKode))];
  const rekAda = await prisma.masterRekening.findMany({ where: { kode: { in: kodeRek }, status: "aktif" }, select: { kode: true } });
  const rekHilang = kodeRek.filter((k) => !rekAda.some((r) => r.kode === k));
  if (rekHilang.length) return NextResponse.json({ message: `Kode rekening tidak aktif/tidak ada di master: ${rekHilang.join(", ")}.` }, { status: 422 });
  if (d.sumberDanaKode && !(await prisma.masterSumberPendanaan.findUnique({ where: { kode: d.sumberDanaKode } }))) {
    return NextResponse.json({ message: `Sumber pendanaan ${d.sumberDanaKode} tidak ada di master.` }, { status: 422 });
  }
  if (d.penandatanganNip && !(await prisma.pegawai.findFirst({ where: { nip: d.penandatanganNip, skpdId: pra.skpdId } }))) {
    return NextResponse.json({ message: "Penandatangan harus pegawai SKPD ini." }, { status: 422 });
  }

  const lama = new Set((await prisma.praRkaRincian.findMany({ where: { praRkaId: id }, select: { id: true } })).map((r) => r.id));
  const rincian = d.rincian.map((r, i) => {
    const volume = volumeDari(r.koefisien);
    return {
      id: r.id && lama.has(r.id) ? r.id : undefined,
      urutan: i, rekeningKode: r.rekeningKode, kelompok: r.kelompok, subKelompok: r.subKelompok,
      uraian: r.uraian, spesifikasi: r.spesifikasi, koefisien: r.koefisien, volume,
      satuan: satuanDari(r.koefisien), harga: BigInt(r.harga), ppnPersen: r.ppnPersen,
      jumlah: BigInt(jumlahDari(volume, r.harga, r.ppnPersen)),
    };
  });
  const total = rincian.reduce((s, r) => s + r.jumlah, BigInt(0));
  const { rincian: _r, alokasiSebelum, alokasiBerikut, ...header } = d;
  void _r;
  const dipertahankan = rincian.flatMap((r) => (r.id ? [r.id] : []));
  await prisma.$transaction([
    prisma.praRkaRincian.deleteMany({ where: { praRkaId: id, id: { notIn: dipertahankan } } }),
    ...rincian.map(({ id: rid, ...r }) => rid
      ? prisma.praRkaRincian.update({ where: { id: rid }, data: r })
      : prisma.praRkaRincian.create({ data: { ...r, praRkaId: id } })),
    prisma.praRka.update({
      where: { id },
      data: {
        ...header,
        alokasiSebelum: alokasiSebelum == null ? null : BigInt(alokasiSebelum),
        alokasiBerikut: alokasiBerikut == null ? null : BigInt(alokasiBerikut),
        totalAnggaran: total,
        pracekStatus: "BELUM", pracek: Prisma.DbNull, pracekAt: null, // isian berubah: pra-cek harus diulang
      },
    }),
  ]);
  // perubahan oleh pejabat tampil di riwayat agar bidang mengetahuinya: Kepala SKPD selalu (D48),
  // Kepala Bidang bila mengubah PRA-RKA yang diajukan/disusun operator (D55)
  const olehKabid = auth.user.role === "kepala_bidang" && (pra.status === "DIAJUKAN_KABID" || pra.dibuatOlehId !== auth.user.id);
  if (auth.user.role === "kepala_skpd" || olehKabid) {
    await prisma.praRkaRiwayat.create({
      data: { praRkaId: id, aksi: "ubah", dari: pra.status, ke: pra.status, versi: pra.versi, actorId: auth.user.id,
        catatan: `Isian diubah ${olehKabid ? "Kepala Bidang" : "Kepala SKPD"} (total ${formatRupiah(total)}).` },
    });
  }
  await audit(auth.user.id, "update", "pra_rka", id, { rincian: rincian.length, total: total.toString(), role: auth.user.role });
  return NextResponse.json({ ok: true, total: total.toString() });
}

const Hapus = z.object({ alasan: z.string().trim().max(1000).optional() });

// Hapus PRA-RKA berstatus Draft (D52): operator atau Kepala Bidang di bidangnya (D55), atau Kepala SKPD-nya. Status lain ditolak.
// Isi terakhir disimpan di audit log; bila Kepala SKPD yang menghapus, alasan wajib dan bidang diberi tahu.
export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/pra-rka/[id]">) {
  const auth = await apiUser(["operator_skpd", "kepala_bidang", "kepala_skpd"]);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const pra = await prisma.praRka.findUnique({ where: { id }, include: { skpd: { select: { nama: true } } } });
  if (!pra || !bisaLihat(auth.user, pra)) return NextResponse.json({ message: "PRA-RKA tidak ditemukan." }, { status: 404 });
  if (!tahunBerjalan(pra)) return NextResponse.json({ message: pesanArsip(pra.tahun) }, { status: 409 });
  if (pra.status !== "DRAFT") {
    return NextResponse.json({ message: "Hanya PRA-RKA berstatus Draft yang dapat dihapus." }, { status: 409 });
  }
  if (!bisaHapus(auth.user, pra)) return NextResponse.json({ message: "Anda tidak dapat menghapus PRA-RKA ini." }, { status: 403 });
  const body = await bacaJson(req);
  if (body.error) return body.error;
  const p = Hapus.safeParse(body.data);
  if (!p.success) return NextResponse.json({ message: p.error.issues[0].message }, { status: 422 });
  const alasan = p.data.alasan || null;
  const olehKadis = auth.user.role === "kepala_skpd";
  if (olehKadis && (alasan?.length ?? 0) < 5) {
    return NextResponse.json({ message: "Tuliskan alasan penghapusan (minimal 5 karakter)." }, { status: 422 });
  }
  const isi = await snapshotPraRka(id);
  await prisma.$transaction(async (tx) => {
    // notifikasi dicatat sebelum dihapus; tautan outbox ke PRA-RKA menjadi null (ON DELETE SET NULL)
    if (olehKadis) await antrekanNotifikasiHapus(tx, pra, alasan!);
    await tx.praRka.delete({ where: { id } });
  });
  await audit(auth.user.id, "hapus", "pra_rka", id, { alasan, status: pra.status, isi });
  return NextResponse.json({ ok: true });
}
