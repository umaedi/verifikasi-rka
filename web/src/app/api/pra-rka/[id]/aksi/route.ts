import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { PraRkaStatus } from "@/generated/prisma/enums";
import { apiUser, bacaJson } from "@/lib/api";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { bisaEdit, bisaPeriksa, TAHAP } from "@/lib/praRka";
import { snapshotPraRka } from "@/lib/praRkaData";

const Aksi = z.object({
  aksi: z.enum(["ajukan", "setujui", "kembalikan"]),
  catatan: z.string().trim().max(2000).optional(),
  // catatan pemeriksa per bagian: umum | header | indikator | rincian:<id>
  catatanBaris: z.array(z.object({ target: z.string().max(80), isi: z.string().trim().min(1).max(2000) })).max(200).optional(),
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
  const { aksi, catatan, catatanBaris = [] } = p.data;
  const pra = await prisma.praRka.findUnique({ where: { id }, include: { _count: { select: { rincian: true } } } });
  if (!pra) return NextResponse.json({ message: "PRA-RKA tidak ditemukan." }, { status: 404 });

  let ke: PraRkaStatus;
  let versi = pra.versi;
  if (aksi === "ajukan") {
    if (!bisaEdit(auth.user, pra)) return NextResponse.json({ message: "Hanya SKPD pemilik yang dapat mengajukan PRA-RKA berstatus Draft/Perlu revisi." }, { status: 403 });
    if (pra._count.rincian === 0) return NextResponse.json({ message: "Rincian belanja masih kosong." }, { status: 422 });
    if (pra.pracekStatus !== "SELESAI") return NextResponse.json({ message: "Jalankan pra-cek atas isian terakhir sebelum mengajukan." }, { status: 422 });
    const e = (pra.pracek as Pracek)?.jumlah?.E ?? 0;
    if (e > 0) return NextResponse.json({ message: `Pra-cek masih menemukan ${e} Error. Perbaiki dulu sebelum mengajukan.` }, { status: 422 });
    // revisi kembali ke tahap yang mengembalikan; pengajuan pertama ke BAPPERIDA
    const terakhir = await prisma.praRkaRiwayat.findFirst({ where: { praRkaId: id, aksi: "kembalikan" }, orderBy: { createdAt: "desc" } });
    ke = pra.status === "REVISI" && terakhir?.dari === "DIAJUKAN_BPKAD" ? "DIAJUKAN_BPKAD" : "DIAJUKAN_BAPPERIDA";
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
  }

  const tahapNama = TAHAP[pra.status]?.nama;
  await prisma.$transaction(async (tx) => {
    if (aksi === "ajukan") {
      await tx.praRkaVersi.create({ data: { praRkaId: id, versi, snapshot: await snapshotPraRka(id, tx) } });
    }
    await tx.praRka.update({ where: { id }, data: { status: ke, versi, ...(aksi === "ajukan" ? { diajukanAt: new Date() } : {}) } });
    await tx.praRkaRiwayat.create({ data: { praRkaId: id, aksi, dari: pra.status, ke, versi, catatan: catatan || null, actorId: auth.user.id } });
    if (tahapNama && catatanBaris.length) {
      await tx.praRkaCatatan.createMany({
        data: catatanBaris.map((c) => ({ praRkaId: id, versi, tahap: tahapNama, target: c.target, isi: c.isi, actorId: auth.user.id })),
      });
    }
  });
  await audit(auth.user.id, aksi, "pra_rka", id, { dari: pra.status, ke, versi, catatan });
  return NextResponse.json({ status: ke, versi });
}
