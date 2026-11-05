import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { apiUser } from "@/lib/api";
import { AKSES } from "@/lib/peran";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { progressAwal } from "@/lib/progress";
import { uploadDir } from "@/lib/storage";

const MAKS_BYTE = 25 * 1024 * 1024; // FR-01

const Meta = z.object({
  jenis: z.enum(["DPA", "RKA"], { message: "Jenis dokumen harus DPA atau RKA." }),
  tahunAnggaran: z.coerce.number().int().min(2020, "Tahun anggaran minimal 2020.").max(2100),
  tanggalAcuan: z.iso.date({ message: "Tanggal acuan harus berformat YYYY-MM-DD." }),
});

export async function POST(req: NextRequest) {
  const auth = await apiUser(AKSES.verifikasiPdf);
  if (auth.error) return auth.error;

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ message: "Pilih berkas PDF yang akan diverifikasi." }, { status: 422 });
  }
  if (file.size > MAKS_BYTE) {
    return NextResponse.json({ message: "Ukuran berkas melebihi 25 MB." }, { status: 422 });
  }
  const meta = Meta.safeParse({
    jenis: form.get("jenis"),
    tahunAnggaran: form.get("tahunAnggaran"),
    tanggalAcuan: form.get("tanggalAcuan"),
  });
  if (!meta.success) {
    return NextResponse.json({ message: meta.error.issues.map((i) => i.message).join(" ") }, { status: 422 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") {
    return NextResponse.json({ message: "Berkas bukan PDF yang valid." }, { status: 422 });
  }
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const ada = await prisma.document.findUnique({ where: { sha256 }, select: { id: true, fileName: true } });
  if (ada) {
    return NextResponse.json(
      { message: `Dokumen yang sama persis sudah pernah diunggah (${ada.fileName}).`, documentId: ada.id },
      { status: 409 },
    );
  }

  // nama berkas = hash isinya, jadi berkas yang sudah ada (mis. sisa baris DB yang dihapus)
  // pasti identik dan aman ditimpa
  const rel = path.join(String(new Date().getFullYear()), `${sha256}.pdf`);
  await mkdir(path.join(uploadDir(), path.dirname(rel)), { recursive: true });
  await writeFile(path.join(uploadDir(), rel), buf);

  let doc;
  try {
    doc = await prisma.document.create({
      data: {
        fileName: file.name,
        filePath: rel,
        sha256,
        fileSize: file.size,
        jenis: meta.data.jenis,
        tahunAnggaran: meta.data.tahunAnggaran,
        tanggalAcuan: new Date(`${meta.data.tanggalAcuan}T00:00:00Z`),
        progress: progressAwal(),
        uploadedById: auth.user.id,
      },
    });
  } catch (e) {
    // dua unggahan berkas yang sama bersamaan: yang kalah mendapat 409 seperti duplikat biasa
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const lain = await prisma.document.findUnique({ where: { sha256 }, select: { id: true } });
      return NextResponse.json(
        { message: "Dokumen yang sama persis baru saja diunggah.", documentId: lain?.id },
        { status: 409 },
      );
    }
    throw e;
  }
  await audit(auth.user.id, "upload", "document", doc.id, { fileName: file.name, sha256 });
  return NextResponse.json({ documentId: doc.id }, { status: 201 });
}
