import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api";
import { prisma } from "@/lib/db";

// Polling progres oleh halaman hasil selama dokumen diproses worker.
export async function GET(_req: Request, ctx: RouteContext<"/api/dokumen/[id]">) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const doc = await prisma.document.findUnique({
    where: { id },
    select: { status: true, progress: true, errorMessage: true },
  });
  if (!doc) return NextResponse.json({ message: "Dokumen tidak ditemukan." }, { status: 404 });
  return NextResponse.json(doc);
}
