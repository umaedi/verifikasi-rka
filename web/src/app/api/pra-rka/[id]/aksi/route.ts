import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { PraRkaStatus } from "@/generated/prisma/enums";
import { apiUser, bacaJson } from "@/lib/api";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { bisaAjukan, bisaLihat, bisaPeriksa, pesanArsip, TAHAP, tahunBerjalan } from "@/lib/praRka";
import { antrekanNotifikasiAlur } from "@/lib/notifikasi";
import { cekPagu, infoPagu } from "@/lib/pagu";
import { snapshotPraRka } from "@/lib/praRkaData";
import { alamatApp, buatQrTandaTangan, hashIsian, hashSnapshot, identitasPemeriksa, sha256 } from "@/lib/tandaTangan";

const Aksi = z.object({
  aksi: z.enum(["ajukan", "setujui", "kembalikan"]),
  catatan: z.string().trim().max(2000).optional(),
  // catatan pemeriksa per bagian: umum | header | indikator | rincian:<id>
  catatanBaris: z.array(z.object({ target: z.string().max(80), isi: z.string().trim().min(1).max(2000) })).max(200).optional(),
  // pernyataan tanda tangan elektronik (QR, D56): wajib untuk setujui (Kepala Bidang, Kepala SKPD,
  // BAPPERIDA, BPKAD) dan untuk ajukan oleh Kepala Bidang (D55); ajukan oleh operator tanpa tanda tangan
  setuju: z.literal(true).optional(),
});

type Pracek = { jumlah?: { E: number } } | null;

export async function POST(req: NextRequest, ctx: RouteContext<"/api/pra-rka/[id]/aksi">) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const body = await bacaJson(req);
  if (body.error) return body.error;
  const p = Aksi.safeParse(body.data);
  if (!p.success) return NextResponse.json({ message: p.error.issues[0].message }, { status: 422 });
  const { aksi, catatan, catatanBaris = [], setuju } = p.data;
  const pra = await prisma.praRka.findUnique({ where: { id }, include: { _count: { select: { rincian: true } }, skpd: { select: { nama: true } } } });
  if (!pra) return NextResponse.json({ message: "PRA-RKA tidak ditemukan." }, { status: 404 });
  if (!tahunBerjalan(pra) && bisaLihat(auth.user, pra)) return NextResponse.json({ message: pesanArsip(pra.tahun) }, { status: 409 });

  let ke: PraRkaStatus;
  let versi = pra.versi;
  // Kepala Bidang yang menyusun sendiri: pengajuannya sekaligus persetujuan tahap Kepala Bidang (D55)
  const ajukanKabid = aksi === "ajukan" && auth.user.role === "kepala_bidang";
  if (aksi === "ajukan") {
    if (!bisaAjukan(auth.user, pra)) return NextResponse.json({ message: "Hanya operator atau Kepala Bidang di bidang pemilik yang dapat mengajukan PRA-RKA berstatus Draft/Perlu revisi." }, { status: 403 });
    if (pra._count.rincian === 0) return NextResponse.json({ message: "Rincian belanja masih kosong." }, { status: 422 });
    if (pra.pracekStatus !== "SELESAI") return NextResponse.json({ message: "Jalankan pra-cek atas isian terakhir sebelum mengajukan." }, { status: 422 });
    const e = (pra.pracek as Pracek)?.jumlah?.E ?? 0;
    if (e > 0) return NextResponse.json({ message: `Pra-cek masih menemukan ${e} Error. Perbaiki dulu sebelum mengajukan.` }, { status: 422 });
    // D44: setiap pengajuan (termasuk revisi) disetujui Kepala Bidang lalu Kepala SKPD;
    // PRA-RKA lama tanpa bidang langsung ke Kepala SKPD
    const [kabid, kadis] = await Promise.all([
      pra.bidangId && !ajukanKabid ? prisma.user.count({ where: { role: "kepala_bidang", bidangId: pra.bidangId, aktif: true } }) : 1,
      prisma.user.count({ where: { role: "kepala_skpd", skpdId: pra.skpdId, aktif: true } }),
    ]);
    if (!kabid) return NextResponse.json({ message: "Bidang ini belum punya akun Kepala Bidang aktif. Minta admin membuatnya sebelum mengajukan." }, { status: 422 });
    if (!kadis) return NextResponse.json({ message: "SKPD ini belum punya akun Kepala SKPD aktif. Minta admin membuatnya sebelum mengajukan." }, { status: 422 });
    ke = pra.bidangId && !ajukanKabid ? "DIAJUKAN_KABID" : "DIAJUKAN_KADIS";
    versi = pra.versi + 1;
  } else {
    const tahap = TAHAP[pra.status];
    if (!tahap || !bisaPeriksa(auth.user, pra)) {
      return NextResponse.json({ message: "PRA-RKA ini tidak sedang menunggu pemeriksaan Anda." }, { status: 403 });
    }
    if (aksi === "kembalikan" && !(catatan && catatan.length >= 5) && catatanBaris.length === 0) {
      return NextResponse.json({ message: "Tuliskan catatan revisi (minimal 5 karakter) agar SKPD tahu apa yang harus diperbaiki." }, { status: 422 });
    }
    ke = aksi === "setujui" ? tahap.lanjut : "REVISI";
    if (aksi === "setujui" && pra.status === "DIAJUKAN_KABID") {
      // Kepala Bidang dapat mengubah isian sebelum menyetujui (D55): pra-cek wajib bersih atas isian terakhir
      if (pra.pracekStatus !== "SELESAI") return NextResponse.json({ message: "Jalankan pra-cek atas isian terakhir sebelum menyetujui." }, { status: 422 });
      const e = (pra.pracek as Pracek)?.jumlah?.E ?? 0;
      if (e > 0) return NextResponse.json({ message: `Pra-cek masih menemukan ${e} Error. Perbaiki dulu sebelum menyetujui.` }, { status: 422 });
    }
    if (aksi === "setujui" && pra.status === "DIAJUKAN_KADIS") {
      // Kepala SKPD dapat mengubah isian (D48): pra-cek wajib bersih atas isian terakhir; total yang
      // diteruskan ke pemeriksa tidak boleh melebihi pagu SKPD
      if (pra.pracekStatus !== "SELESAI") return NextResponse.json({ message: "Jalankan pra-cek atas isian terakhir sebelum menyetujui." }, { status: 422 });
      const e = (pra.pracek as Pracek)?.jumlah?.E ?? 0;
      if (e > 0) return NextResponse.json({ message: `Pra-cek masih menemukan ${e} Error. Perbaiki dulu sebelum menyetujui.` }, { status: 422 });
      const salahPagu = cekPagu(await infoPagu(pra), Number(pra.totalAnggaran));
      if (salahPagu) return NextResponse.json({ message: salahPagu }, { status: 422 });
      // revisi kembali ke pemeriksa yang mengembalikan (D33): BPKAD bila pengembalian terakhir dari BPKAD
      const terakhir = await prisma.praRkaRiwayat.findFirst({
        where: { praRkaId: id, aksi: "kembalikan", dari: { in: ["DIAJUKAN_BAPPERIDA", "DIAJUKAN_BPKAD"] } }, orderBy: { createdAt: "desc" },
      });
      ke = terakhir?.dari === "DIAJUKAN_BPKAD" ? "DIAJUKAN_BPKAD" : "DIAJUKAN_BAPPERIDA";
    }
  }

  // tanda tangan: setiap persetujuan oleh pejabat/pemeriksa yang bertindak, termasuk pengajuan Kepala Bidang
  let ttd: { id: string; png: Buffer } | null = null;
  if (aksi === "setujui" || ajukanKabid) {
    if (!setuju) return NextResponse.json({ message: "Centang pernyataan tanda tangan elektronik terlebih dahulu." }, { status: 422 });
    const ttdId = randomUUID();
    ttd = { id: ttdId, png: await buatQrTandaTangan(alamatApp(req.nextUrl.origin), ttdId) };
  }

  const tahapNama = ajukanKabid ? TAHAP.DIAJUKAN_KABID!.nama : TAHAP[pra.status]?.nama;
  await prisma.$transaction(async (tx) => {
    if (aksi === "ajukan") {
      await tx.praRkaVersi.create({ data: { praRkaId: id, versi, snapshot: await snapshotPraRka(id, tx) } });
    } else if (aksi === "setujui" && (pra.status === "DIAJUKAN_KABID" || pra.status === "DIAJUKAN_KADIS")) {
      // isian diubah Kepala Bidang/Kepala SKPD sejak diajukan: versi baru, tanda tangan mengikat isian yang diteruskan
      const kini = await snapshotPraRka(id, tx);
      const lama = await tx.praRkaVersi.findUnique({ where: { praRkaId_versi: { praRkaId: id, versi } } });
      if (!lama || hashIsian(lama.snapshot) !== hashIsian(kini)) {
        versi += 1;
        await tx.praRkaVersi.create({ data: { praRkaId: id, versi, snapshot: kini } });
      }
    }
    const keDiperiksa = (ke === "DIAJUKAN_BAPPERIDA" || ke === "DIAJUKAN_BPKAD") && !pra.sampaiPemeriksaAt;
    await tx.praRka.update({
      where: { id },
      data: { status: ke, versi, ...(aksi === "ajukan" ? { diajukanAt: new Date() } : {}), ...(keDiperiksa ? { sampaiPemeriksaAt: new Date() } : {}) },
    });
    const riwayat = await tx.praRkaRiwayat.create({ data: { praRkaId: id, aksi, dari: pra.status, ke, versi, catatan: catatan || null, actorId: auth.user.id } });
    if (ttd) {
      const snap = await tx.praRkaVersi.findUnique({ where: { praRkaId_versi: { praRkaId: id, versi } } });
      if (!snap) throw new Error(`Snapshot versi ${versi} PRA-RKA ${id} tidak ditemukan.`);
      const penanda = await identitasPemeriksa(tx, auth.user);
      await tx.praRkaTandaTangan.create({
        data: {
          id: ttd.id, praRkaId: id, riwayatId: riwayat.id, tahap: tahapNama!, versi, ...penanda,
          gambar: new Uint8Array(ttd.png), gambarSha256: sha256(ttd.png), snapshotSha256: hashSnapshot(snap.snapshot), actorId: auth.user.id,
        },
      });
    }
    // total dibaca ulang: pengajuan memakai total isian terakhir
    const kini = await tx.praRka.findUniqueOrThrow({ where: { id }, select: { totalAnggaran: true } });
    await antrekanNotifikasiAlur(tx, aksi, pra.status, ke, { ...pra, totalAnggaran: kini.totalAnggaran }, versi, catatan);
    if (aksi !== "ajukan" && tahapNama && catatanBaris.length) {
      await tx.praRkaCatatan.createMany({
        data: catatanBaris.map((c) => ({ praRkaId: id, versi, tahap: tahapNama, target: c.target, isi: c.isi, actorId: auth.user.id })),
      });
    }
  });
  await audit(auth.user.id, aksi, "pra_rka", id, { dari: pra.status, ke, versi, catatan });
  return NextResponse.json({ status: ke, versi });
}
