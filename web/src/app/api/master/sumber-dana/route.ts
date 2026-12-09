import { NextResponse, type NextRequest } from "next/server";
import { apiUser } from "@/lib/api";
import { prisma } from "@/lib/db";

// Pilihan sumber pendanaan Kepmendagri Lampiran I.H (aktif, level rincian ke bawah).
export async function GET(req: NextRequest) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  const rows = await prisma.masterSumberPendanaan.findMany({
    where: {
      status: "aktif", level: { in: ["rincian_objek", "sub_rincian_objek", "kode"] },
      ...(q ? { OR: [{ kode: { startsWith: q } }, { uraian: { contains: q, mode: "insensitive" as const } }] } : {}),
    },
    orderBy: { kode: "asc" },
    take: 40,
    select: { kode: true, uraian: true },
  });
  return NextResponse.json({ data: rows });
}
