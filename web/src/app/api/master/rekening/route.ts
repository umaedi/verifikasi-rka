import { NextResponse, type NextRequest } from "next/server";
import { apiUser } from "@/lib/api";
import { prisma } from "@/lib/db";

// Pilihan kode rekening belanja (akun 5) Kepmendagri Lampiran I.J, level sub rincian objek, aktif.
export async function GET(req: NextRequest) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  const rows = await prisma.masterRekening.findMany({
    where: {
      status: "aktif", level: "sub_rincian_objek", kode: { startsWith: "5." },
      ...(q ? { OR: [{ kode: { startsWith: q } }, { uraian: { contains: q, mode: "insensitive" as const } }] } : {}),
    },
    orderBy: { kode: "asc" },
    take: 40,
    select: { kode: true, uraian: true },
  });
  return NextResponse.json({ data: rows });
}
