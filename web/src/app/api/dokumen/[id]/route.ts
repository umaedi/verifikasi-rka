import { rm } from "node:fs/promises";
import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api";
import { AKSES } from "@/lib/peran";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { resolveUpload } from "@/lib/storage";

// Polling progres oleh halaman hasil selama dokumen diproses worker.
export async function GET(_req: Request, ctx: RouteContext<"/api/dokumen/[id]">) {
  const auth = await apiUser(AKSES.verifikasiPdf);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const doc = await prisma.document.findUnique({
    where: { id },
    select: { status: true, progress: true, errorMessage: true },
  });
  if (!doc) return NextResponse.json({ message: "Dokumen tidak ditemukan." }, { status: 404 });
  return NextResponse.json(doc);
}

// Hapus dokumen beserta temuan (cascade) dan berkas PDF-nya; khusus admin.
export async function DELETE(_req: Request, ctx: RouteContext<"/api/dokumen/[id]">) {
  const auth = await apiUser(["admin"]);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const doc = await prisma.document.findUnique({
    where: { id },
    select: { status: true, fileName: true, filePath: true, sha256: true, skor: true },
  });
  if (!doc) return NextResponse.json({ message: "Dokumen tidak ditemukan." }, { status: 404 });
  if (doc.status === "EXTRACTING" || doc.status === "EXTRACTED") {
    return NextResponse.json({ message: "Dokumen sedang diproses worker; tunggu sampai selesai." }, { status: 409 });
  }
  await prisma.document.delete({ where: { id } });
  // nama berkas = SHA-256 isinya dan sha256 unik, jadi tidak ada dokumen lain yang memakainya
  await rm(resolveUpload(doc.filePath), { force: true });
  await audit(auth.user.id, "delete", "document", id, {
    fileName: doc.fileName, sha256: doc.sha256, status: doc.status, skor: doc.skor,
  });
  return NextResponse.json({ ok: true });
}
