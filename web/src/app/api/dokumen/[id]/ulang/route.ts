import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api";
import { AKSES } from "@/lib/peran";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { progressAwal } from "@/lib/progress";

// Masukkan kembali ke antrean worker (mis. setelah gagal atau setelah master diperbarui).
export async function POST(_req: Request, ctx: RouteContext<"/api/dokumen/[id]/ulang">) {
  const auth = await apiUser(AKSES.verifikasiPdf);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const doc = await prisma.document.findUnique({ where: { id }, select: { status: true } });
  if (!doc) return NextResponse.json({ message: "Dokumen tidak ditemukan." }, { status: 404 });
  if (["DRAFT", "EXTRACTING", "EXTRACTED"].includes(doc.status)) {
    return NextResponse.json({ message: "Dokumen sedang diproses." }, { status: 409 });
  }
  await prisma.$transaction([
    prisma.finding.deleteMany({ where: { documentId: id } }),
    prisma.document.update({
      where: { id },
      data: {
        status: "DRAFT", progress: progressAwal(), errorMessage: null, skor: null,
        jumlahE: 0, jumlahW: 0, jumlahI: 0, processedAt: null,
      },
    }),
  ]);
  await audit(auth.user.id, "reprocess", "document", id, { dari: doc.status });
  return NextResponse.json({ ok: true });
}
