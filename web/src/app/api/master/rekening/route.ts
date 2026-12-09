import { NextResponse, type NextRequest } from "next/server";
import { apiUser } from "@/lib/api";
import { prisma } from "@/lib/db";

export type RekeningPilihan = {
  kode: string;
  uraian: string;
  keterangan: string;
  // rincian objek tempat kode berada; dipakai sebagai judul kelompok hasil pencarian
  grup: { kode: string; uraian: string };
  // kelompok > jenis > objek (uraian Kepmendagri)
  jalur: { kode: string; uraian: string }[];
  // keterangan kelompok (5.1 Belanja Operasi: manfaat jangka pendek; 5.2 Belanja Modal: > 1 periode)
  kelompokKeterangan: string;
};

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

  // induk: 5.1 (kelompok), 5.1.02 (jenis), 5.1.02.01 (objek), 5.1.02.01.004 (rincian objek)
  const induk = new Set<string>();
  for (const r of pilih) {
    const s = r.kode.split(".");
    for (let i = 2; i < s.length; i++) induk.add(s.slice(0, i).join("."));
  }
  const nama = new Map(
    (await prisma.masterRekening.findMany({
      where: { kode: { in: [...induk] } }, select: { kode: true, uraian: true, keterangan: true },
    })).map((r) => [r.kode, r]),
  );
  const ambil = (k: string) => ({ kode: k, uraian: nama.get(k)?.uraian ?? "" });

  const data: RekeningPilihan[] = pilih.map((r) => {
    const s = r.kode.split(".");
    const k = (n: number) => s.slice(0, n).join(".");
    return {
      ...r,
      grup: ambil(k(5)),
      jalur: [ambil(k(2)), ambil(k(3)), ambil(k(4))],
      kelompokKeterangan: nama.get(k(2))?.keterangan ?? "",
    };
  });
  return NextResponse.json({ data, lebih });
}
