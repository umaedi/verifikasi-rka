import { ArrowRight, FilePlus2 } from "lucide-react";
import Link from "next/link";
import { TabelPraRka } from "@/components/pra-rka/TabelPraRka";
import { Card, PageHeader, StatCard } from "@/components/ui";
import type { PraRkaStatus } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rupiah } from "@/lib/format";
import { ringkasPagu } from "@/lib/pagu";
import { lingkupDaftar, TAHUN_PRA_RKA } from "@/lib/praRka";

export const metadata = { title: "Beranda" };

const PERLU: Record<string, { status: PraRkaStatus[]; judul: string; kosong: string }> = {
  operator_skpd: { status: ["REVISI", "DRAFT"], judul: "Perlu dilengkapi / direvisi", kosong: "Tidak ada PRA-RKA yang menunggu tindakan Anda." },
  kepala_bidang: { status: ["DIAJUKAN_KABID"], judul: "Menunggu persetujuan Anda", kosong: "Tidak ada PRA-RKA bidang yang menunggu persetujuan." },
  kepala_skpd: { status: ["DIAJUKAN_KADIS"], judul: "Menunggu persetujuan Anda", kosong: "Tidak ada PRA-RKA yang menunggu persetujuan." },
  verifikator_bapperida: { status: ["DIAJUKAN_BAPPERIDA"], judul: "Menunggu pemeriksaan BAPPERIDA", kosong: "Tidak ada antrean pemeriksaan." },
  verifikator_bpkad: { status: ["DIAJUKAN_BPKAD"], judul: "Menunggu pemeriksaan BPKAD", kosong: "Tidak ada antrean pemeriksaan." },
  admin: { status: ["DIAJUKAN_KABID", "DIAJUKAN_KADIS", "DIAJUKAN_BAPPERIDA", "DIAJUKAN_BPKAD"], judul: "Sedang dalam persetujuan", kosong: "Tidak ada PRA-RKA yang sedang dalam persetujuan." },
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
  // pagu untuk peran SKPD: bidang (operator/kepala bidang) atau seluruh SKPD (kepala SKPD)
  const pagu = user.skpdId && ["operator_skpd", "kepala_bidang", "kepala_skpd"].includes(user.role)
    ? await ringkasPagu(TAHUN_PRA_RKA, user.skpdId) : null;
  const paguSaya = pagu && (user.role === "kepala_skpd"
    ? { label: "SKPD", nilai: pagu.paguSkpd, pakai: pagu.terpakai }
    : (() => { const b = pagu.bidang.find((x) => x.id === user.bidangId); return b ? { label: b.nama, nilai: b.pagu, pakai: b.terpakai } : null; })());
  const n = (s: PraRkaStatus[]) => hitung.filter((h) => s.includes(h.status)).reduce((a, h) => a + h._count._all, 0);
  return (
    <>
      <PageHeader
        title={`Selamat datang, ${user.nama.split(" ")[0]}`}
        subtitle={`Penyusunan dan persetujuan PRA-RKA Tahun Anggaran ${TAHUN_PRA_RKA}: bidang → Kepala Bidang → Kepala SKPD → BAPPERIDA → BPKAD → SIPD.`}
        action={user.role === "operator_skpd" && <Link href="/pra-rka/baru" className="btn btn-primary"><FilePlus2 size={16} /> Susun PRA-RKA</Link>}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Draft / revisi" value={n(["DRAFT", "REVISI"])} />
        <StatCard label="Persetujuan SKPD" value={n(["DIAJUKAN_KABID", "DIAJUKAN_KADIS"])} hint="Kepala Bidang / Kepala SKPD" />
        <StatCard label="Diperiksa BAPPERIDA" value={n(["DIAJUKAN_BAPPERIDA"])} />
        <StatCard label="Diperiksa BPKAD" value={n(["DIAJUKAN_BPKAD"])} />
        <StatCard label="Disetujui" value={n(["DISETUJUI"])} />
        <StatCard label="Anggaran disetujui" value={rupiah(total._sum.totalAnggaran ?? 0)} />
      </div>
      {paguSaya && (
        <div className={`mb-6 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg px-5 py-3 text-sm ${paguSaya.nilai == null ? "bg-warning-soft text-warning-ink" : paguSaya.pakai > paguSaya.nilai ? "bg-danger-soft text-danger-ink" : "card"}`}>
          {paguSaya.nilai == null ? (
            <span>Pagu {paguSaya.label} {TAHUN_PRA_RKA} belum {user.role === "kepala_skpd" ? "ditetapkan BAPPERIDA" : "dibagi Kepala SKPD"}; PRA-RKA belum dapat disusun.</span>
          ) : (
            <>
              <span><span className="text-muted">Pagu {paguSaya.label}</span> <b className="text-heading">{rupiah(paguSaya.nilai)}</b></span>
              <span><span className="text-muted">PRA-RKA disusun</span> <b className="text-heading">{rupiah(paguSaya.pakai)}</b></span>
              <span><span className="text-muted">Sisa</span> <b className={paguSaya.pakai > paguSaya.nilai ? "text-danger-ink" : "text-success-ink"}>{rupiah(paguSaya.nilai - paguSaya.pakai)}</b></span>
              {user.role === "kepala_skpd" && pagu && <Link href="/pagu-bidang" className="ml-auto text-primary hover:underline">Dibagi ke bidang {rupiah(pagu.teralokasi)} →</Link>}
            </>
          )}
        </div>
      )}
      <Card title={perlu.judul} action={<Link href="/pra-rka" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">Semua PRA-RKA <ArrowRight size={14} /></Link>} bodyClass="overflow-x-auto">
        <TabelPraRka rows={antrean} kosong={perlu.kosong} />
      </Card>
    </>
  );
}
