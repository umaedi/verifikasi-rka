import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiUser } from "@/lib/api";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hitungSkor } from "@/lib/rules";

const Review = z
  .object({
    status: z.enum(["OPEN", "ACCEPT", "OVERRIDE", "FALSE_POSITIVE"]),
    note: z.string().trim().max(2000).optional(),
  })
  .refine((r) => !["OVERRIDE", "FALSE_POSITIVE"].includes(r.status) || (r.note && r.note.length >= 5), {
    message: "Catatan wajib diisi (minimal 5 karakter) untuk Diabaikan atau Salah deteksi (PRD FR-05).",
  });

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/temuan/[id]">) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const parsed = Review.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ message: parsed.error.issues.map((i) => i.message).join(" ") }, { status: 422 });
  }
  const f = await prisma.finding.findUnique({ where: { id }, select: { documentId: true, status: true } });
  if (!f) return NextResponse.json({ message: "Temuan tidak ditemukan." }, { status: 404 });

  const { status, note } = parsed.data;
  const hasil = await prisma.$transaction(async (tx) => {
    await tx.finding.update({
      where: { id },
      data: {
        status,
        note: note || null,
        reviewedById: status === "OPEN" ? null : auth.user.id,
        reviewedAt: status === "OPEN" ? null : new Date(),
      },
    });
    const semua = await tx.finding.findMany({ where: { documentId: f.documentId }, select: { ruleId: true, severity: true, status: true } });
    const skor = hitungSkor(semua);
    const masihOpen = semua.some((x) => x.status === "OPEN");
    await tx.document.update({
      where: { id: f.documentId },
      data: { skor, status: masihOpen ? "VALIDATED" : "REVIEWED" },
    });
    return { skor, masihOpen };
  });
  await audit(auth.user.id, "review", "finding", id, { dari: f.status, ke: status, note });
  return NextResponse.json(hasil);
}
