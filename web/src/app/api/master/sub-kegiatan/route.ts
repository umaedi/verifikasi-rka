import { NextResponse, type NextRequest } from "next/server";
import { apiUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { bidangSkpd, kodeKonkret } from "@/lib/praRka";

// Pilihan sub kegiatan Kepmendagri (aktif) untuk SKPD operator: bidang urusan SKPD + lintas urusan X.XX.
export async function GET(req: NextRequest) {
  const auth = await apiUser(["operator_skpd", "kepala_bidang"]);
  if (auth.error) return auth.error;
  const skpd = auth.user.skpdId ? await prisma.skpd.findUnique({ where: { id: auth.user.skpdId } }) : null;
  if (!skpd) return NextResponse.json({ message: "Akun operator belum dikaitkan dengan SKPD. Hubungi admin." }, { status: 422 });
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  const bidang = bidangSkpd(skpd.kode);
  const rows = await prisma.masterSubkegiatan.findMany({
    where: {
      status: "aktif",
      OR: [...bidang.map((b) => ({ kode: { startsWith: `${b}.` } })), { kode: { startsWith: "X.XX." } }],
      ...(q ? { AND: [{ OR: [{ kode: { contains: q } }, { uraian: { contains: q, mode: "insensitive" as const } }] }] } : {}),
    },
    orderBy: { kode: "asc" },
    take: 40,
  });
  return NextResponse.json({
    bidang,
    data: rows.map((r) => ({
      kode: kodeKonkret(r.kode, skpd.kode), kodeMaster: r.kode, uraian: r.uraian,
      indikator: r.indikator, satuan: r.satuan, kinerja: r.kinerja,
    })),
  });
}
