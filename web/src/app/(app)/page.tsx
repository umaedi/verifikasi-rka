import { ArrowRight, FilePlus2 } from "lucide-react";
import Link from "next/link";
import { TabelPraRka } from "@/components/pra-rka/TabelPraRka";
import { Card, PageHeader, StatCard } from "@/components/ui";
import type { PraRkaStatus } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rupiah } from "@/lib/format";
import { lingkupDaftar, TAHUN_PRA_RKA } from "@/lib/praRka";

export const metadata = { title: "Beranda" };

const PERLU: Record<string, { status: PraRkaStatus[]; judul: string; kosong: string }> = {
  operator_skpd: { status: ["REVISI", "DRAFT"], judul: "Perlu dilengkapi / direvisi", kosong: "Tidak ada PRA-RKA yang menunggu tindakan Anda." },
  kepala_bidang: { status: ["DRAFT", "REVISI"], judul: "Sedang disusun bidang Anda", kosong: "Tidak ada PRA-RKA bidang yang sedang disusun." },
  kepala_skpd: { status: ["DRAFT", "REVISI"], judul: "Sedang disusun bidang-bidang", kosong: "Tidak ada PRA-RKA yang sedang disusun." },
  verifikator_bapperida: { status: ["DIAJUKAN_BAPPERIDA"], judul: "Menunggu pemeriksaan BAPPERIDA", kosong: "Tidak ada antrean pemeriksaan." },
  verifikator_bpkad: { status: ["DIAJUKAN_BPKAD"], judul: "Menunggu pemeriksaan BPKAD", kosong: "Tidak ada antrean pemeriksaan." },
  admin: { status: ["DIAJUKAN_BAPPERIDA", "DIAJUKAN_BPKAD"], judul: "Sedang diperiksa", kosong: "Tidak ada PRA-RKA yang sedang diperiksa." },
};

export default async function Beranda() {
  const user = await requireUser();
  const lingkup = { tahun: TAHUN_PRA_RKA, ...lingkupDaftar(user) };
  const perlu = PERLU[user.role];
  const [hitung, total, antrean] = await Promise.all([
    prisma.praRka.groupBy({ by: ["status"], where: lingkup, _count: { _all: true } }),
    prisma.praRka.aggregate({ where: { ...lingkup, status: "DISETUJUI" }, _sum: { totalAnggaran: true } }),
    prisma.praRka.findMany({
      where: { ...lingkup, status: { in: perlu.status } }, orderBy: { updatedAt: "asc" }, take: 20,
      include: { skpd: { select: { nama: true } }, bidang: { select: { nama: true } } },
    }),
  ]);
  const n = (s: PraRkaStatus[]) => hitung.filter((h) => s.includes(h.status)).reduce((a, h) => a + h._count._all, 0);
  return (
    <>
      <PageHeader
        title={`Selamat datang, ${user.nama.split(" ")[0]}`}
        subtitle={`Penyusunan dan persetujuan PRA-RKA Tahun Anggaran ${TAHUN_PRA_RKA}: SKPD → BAPPERIDA → BPKAD → SIPD.`}
        action={user.role === "operator_skpd" && <Link href="/pra-rka/baru" className="btn btn-primary"><FilePlus2 size={16} /> Susun PRA-RKA</Link>}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Draft / revisi" value={n(["DRAFT", "REVISI"])} />
        <StatCard label="Diperiksa BAPPERIDA" value={n(["DIAJUKAN_BAPPERIDA"])} />
        <StatCard label="Diperiksa BPKAD" value={n(["DIAJUKAN_BPKAD"])} />
        <StatCard label="Disetujui" value={n(["DISETUJUI"])} />
        <StatCard label="Anggaran disetujui" value={rupiah(total._sum.totalAnggaran ?? 0)} />
      </div>
      <Card title={perlu.judul} action={<Link href="/pra-rka" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">Semua PRA-RKA <ArrowRight size={14} /></Link>} bodyClass="overflow-x-auto">
        <TabelPraRka rows={antrean} kosong={perlu.kosong} />
      </Card>
    </>
  );
}
