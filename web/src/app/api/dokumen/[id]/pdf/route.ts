import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api";
import { AKSES } from "@/lib/peran";
import { prisma } from "@/lib/db";
import { resolveUpload } from "@/lib/storage";

export async function GET(_req: Request, ctx: RouteContext<"/api/dokumen/[id]/pdf">) {
  const auth = await apiUser(AKSES.verifikasiPdf);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const doc = await prisma.document.findUnique({ where: { id }, select: { filePath: true, fileName: true } });
  if (!doc) return NextResponse.json({ message: "Dokumen tidak ditemukan." }, { status: 404 });
  const buf = await readFile(resolveUpload(doc.filePath));
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
