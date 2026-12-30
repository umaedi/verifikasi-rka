import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { apiUser } from "@/lib/api";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { bisaLihat, milikOperator, pesanArsip, REF_AKSES, tahunBerjalan } from "@/lib/praRka";
import { uploadDir } from "@/lib/storage";

const MAKS_BYTE = 25 * 1024 * 1024;

/** Riwayat pencocokan (terbaru dulu) untuk polling UI. */
export async function GET(_req: Request, ctx: RouteContext<"/api/pra-rka/[id]/pencocokan">) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const pra = await prisma.praRka.findUnique({ where: { id }, select: REF_AKSES });
  if (!pra || !bisaLihat(auth.user, pra)) return NextResponse.json({ message: "PRA-RKA tidak ditemukan." }, { status: 404 });
  const data = await prisma.pencocokanSipd.findMany({
    where: { praRkaId: id }, orderBy: { createdAt: "desc" }, take: 10,
    select: { id: true, versi: true, fileName: true, status: true, hasil: true, galat: true, createdAt: true, selesaiAt: true, uploadedBy: { select: { nama: true } } },
  });
  return NextResponse.json({ data });
}

/** Operator SKPD mengunggah cetakan RKA SIPD atas PRA-RKA yang sudah disetujui BPKAD. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/pra-rka/[id]/pencocokan">) {
  const auth = await apiUser(["operator_skpd", "kepala_bidang"]);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const pra = await prisma.praRka.findUnique({ where: { id }, select: { ...REF_AKSES, versi: true, tahun: true } });
  if (pra && !tahunBerjalan(pra) && bisaLihat(auth.user, pra)) return NextResponse.json({ message: pesanArsip(pra.tahun) }, { status: 409 });
  if (!pra || !milikOperator(auth.user, pra)) return NextResponse.json({ message: "PRA-RKA tidak ditemukan." }, { status: 404 });
  if (pra.status !== "DISETUJUI") {
    return NextResponse.json({ message: "Pencocokan hanya untuk PRA-RKA yang sudah disetujui BPKAD." }, { status: 409 });
  }
  const berjalan = await prisma.pencocokanSipd.count({ where: { praRkaId: id, status: { in: ["ANTRE", "PROSES"] } } });
  if (berjalan) return NextResponse.json({ message: "Pencocokan sebelumnya masih diproses." }, { status: 409 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ message: "Pilih berkas PDF cetakan RKA dari SIPD." }, { status: 422 });
  if (file.size > MAKS_BYTE) return NextResponse.json({ message: "Ukuran berkas melebihi 25 MB." }, { status: 422 });
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") return NextResponse.json({ message: "Berkas bukan PDF yang valid." }, { status: 422 });

  const sha256 = createHash("sha256").update(buf).digest("hex");
  // nama berkas = hash isi: unggahan ulang berkas yang sama menimpa berkas identik
  const rel = path.join("pencocokan", String(pra.tahun), `${sha256}.pdf`);
  await mkdir(path.join(uploadDir(), path.dirname(rel)), { recursive: true });
  await writeFile(path.join(uploadDir(), rel), buf);

  const p = await prisma.pencocokanSipd.create({
    data: { praRkaId: id, versi: pra.versi, fileName: file.name.slice(0, 255), filePath: rel, sha256, fileSize: file.size, uploadedById: auth.user.id },
    select: { id: true, status: true },
  });
  await audit(auth.user.id, "unggah_sipd", "pra_rka", id, { pencocokanId: p.id, sha256 });
  return NextResponse.json(p, { status: 201 });
}
