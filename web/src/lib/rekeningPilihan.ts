import "server-only";
import { prisma } from "./db";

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

/** Lengkapi kode rekening (sub rincian objek) dengan jalur induk & keterangan Kepmendagri untuk dropdown. */
export async function lengkapiRekening(rows: { kode: string; uraian: string; keterangan: string }[]): Promise<RekeningPilihan[]> {
  // induk: 5.1 (kelompok), 5.1.02 (jenis), 5.1.02.01 (objek), 5.1.02.01.004 (rincian objek)
  const induk = new Set<string>();
  for (const r of rows) {
    const s = r.kode.split(".");
    for (let i = 2; i < s.length; i++) induk.add(s.slice(0, i).join("."));
  }
  const nama = new Map(
    (await prisma.masterRekening.findMany({
      where: { kode: { in: [...induk] } }, select: { kode: true, uraian: true, keterangan: true },
    })).map((r) => [r.kode, r]),
  );
  const ambil = (k: string) => ({ kode: k, uraian: nama.get(k)?.uraian ?? "" });

  return rows.map((r) => {
    const s = r.kode.split(".");
    const k = (n: number) => s.slice(0, n).join(".");
    return {
      ...r,
      grup: ambil(k(5)),
      jalur: [ambil(k(2)), ambil(k(3)), ambil(k(4))],
      kelompokKeterangan: nama.get(k(2))?.keterangan ?? "",
    };
  });
}
