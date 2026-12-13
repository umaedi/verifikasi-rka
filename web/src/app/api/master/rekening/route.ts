import { NextResponse, type NextRequest } from "next/server";
import { apiUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { lengkapiRekening } from "@/lib/rekeningPilihan";

export type { RekeningPilihan } from "@/lib/rekeningPilihan";

const BATAS = 80;

// Pilihan kode rekening belanja (akun 5) Kepmendagri Lampiran I.J, level sub rincian objek, aktif,
// beserta keterangan Kepmendagri dan jalur induknya agar SKPD dapat membedakan kode yang uraiannya mirip.
export async function GET(req: NextRequest) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  // setiap kata harus muncul di uraian ("kendaraan dinas" = kendaraan DAN dinas)
  const kata = q.split(/\s+/).filter(Boolean).slice(0, 6);
  const kodeSaja = /^\d+(\.\d+)*\.?$/.test(q);
  const rows = await prisma.masterRekening.findMany({
    where: {
      status: "aktif", level: "sub_rincian_objek",
      AND: [
        { kode: { startsWith: "5." } },
        ...(kodeSaja ? [{ kode: { startsWith: q } }]
          : kata.map((k) => ({ uraian: { contains: k, mode: "insensitive" as const } }))),
      ],
    },
    orderBy: { kode: "asc" },
    take: BATAS + 1,
    select: { kode: true, uraian: true, keterangan: true },
  });
  const lebih = rows.length > BATAS;
  const pilih = rows.slice(0, BATAS);

  const data = await lengkapiRekening(pilih);
  return NextResponse.json({ data, lebih });
}
