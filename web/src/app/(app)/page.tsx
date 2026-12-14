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

const PERLU: Record<
  string,
  { status: PraRkaStatus[]; judul: string; kosong: string }
> = {
  operator_skpd: {
    status: ["REVISI", "DRAFT"],
    judul: "Perlu dilengkapi / direvisi",
    kosong: "Tidak ada PRA-RKA yang menunggu tindakan Anda.",
  },
  kepala_bidang: {
    // Kepala Bidang juga menyusun (D55): draft dan revisi bidang ikut ditampilkan
    status: ["DIAJUKAN_KABID", "REVISI", "DRAFT"],
    judul: "Perlu tindakan Anda",
    kosong: "Tidak ada PRA-RKA bidang yang menunggu persetujuan atau perlu dilengkapi.",
  },
  kepala_skpd: {
    status: ["DIAJUKAN_KADIS"],
    judul: "Menunggu persetujuan Anda",
    kosong: "Tidak ada PRA-RKA yang menunggu persetujuan.",
  },
  verifikator_bapperida: {
    status: ["DIAJUKAN_BAPPERIDA"],
    judul: "Menunggu pemeriksaan BAPPERIDA",
    kosong: "Tidak ada antrean pemeriksaan.",
  },
  verifikator_bpkad: {
    status: ["DIAJUKAN_BPKAD"],
    judul: "Menunggu pemeriksaan BPKAD",
    kosong: "Tidak ada antrean pemeriksaan.",
  },
  admin: {
    status: [
      "DIAJUKAN_KABID",
      "DIAJUKAN_KADIS",
      "DIAJUKAN_BAPPERIDA",
      "DIAJUKAN_BPKAD",
    ],
    judul: "Sedang dalam persetujuan",
    kosong: "Tidak ada PRA-RKA yang sedang dalam persetujuan.",
  },
};

export default async function Beranda() {
  const user = await requireUser();
  const lingkup = { tahun: TAHUN_PRA_RKA, ...lingkupDaftar(user) };
  const perlu = PERLU[user.role];
  const [hitung, total, antrean] = await Promise.all([
    prisma.praRka.groupBy({
      by: ["status"],
      where: lingkup,
      _count: { _all: true },
    }),
    prisma.praRka.aggregate({
      where: { ...lingkup, status: "DISETUJUI" },
      _sum: { totalAnggaran: true },
    }),
    prisma.praRka.findMany({
      where: { ...lingkup, status: { in: perlu.status } },
      orderBy: { updatedAt: "asc" },
      take: 20,
      include: {
        skpd: { select: { nama: true } },
        bidang: { select: { nama: true } },
      },
    }),
  ]);
  // angka pagu di lingkungan SKPD hanya untuk Kepala SKPD (D48)
  const pagu =
    user.role === "kepala_skpd" && user.skpdId
      ? await ringkasPagu(TAHUN_PRA_RKA, user.skpdId)
      : null;
  const n = (s: PraRkaStatus[]) =>
    hitung
      .filter((h) => s.includes(h.status))
      .reduce((a, h) => a + h._count._all, 0);
  return (
    <>
      <PageHeader
        title={`Selamat datang, ${user.nama.split(" ")[0]}`}
        subtitle={`Penyusunan dan persetujuan PRA-RKA Tahun Anggaran ${TAHUN_PRA_RKA}: bidang → Kepala Bidang → Kepala SKPD → BAPPERIDA → BPKAD → SIPD.`}
        action={
          (user.role === "operator_skpd" || user.role === "kepala_bidang") && (
            <Link href="/pra-rka/baru" className="btn btn-primary">
              <FilePlus2 size={16} /> Susun PRA-RKA
            </Link>
          )
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Draft / revisi" value={n(["DRAFT", "REVISI"])} />
        <StatCard
          label="Persetujuan SKPD"
          value={n(["DIAJUKAN_KABID", "DIAJUKAN_KADIS"])}
        />
        <StatCard
          label="Diperiksa BAPPERIDA"
          value={n(["DIAJUKAN_BAPPERIDA"])}
        />
        <StatCard label="Diperiksa BPKAD" value={n(["DIAJUKAN_BPKAD"])} />
        <StatCard label="Disetujui" value={n(["DISETUJUI"])} />
        <StatCard
          label="Anggaran disetujui"
          value={rupiah(total._sum.totalAnggaran ?? 0)}
        />
      </div>
      {pagu && (
        <div
          className={`mb-6 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg px-5 py-3 text-sm ${pagu.paguSkpd == null ? "bg-warning-soft text-warning-ink" : pagu.diteruskan > pagu.paguSkpd ? "bg-danger-soft text-danger-ink" : "card"}`}
        >
          {pagu.paguSkpd == null ? (
            <span>
              Pagu SKPD {TAHUN_PRA_RKA} belum ditetapkan BAPPERIDA; bidang belum
              dapat menyusun PRA-RKA.
            </span>
          ) : (
            <>
              <span>
                <span className="text-muted">Pagu SKPD</span>{" "}
                <b className="text-heading">{rupiah(pagu.paguSkpd)}</b>
              </span>
              <span>
                <span className="text-muted">Sudah diteruskan</span>{" "}
                <b className="text-heading">{rupiah(pagu.diteruskan)}</b>
              </span>
              <span>
                <span className="text-muted">Dalam proses</span>{" "}
                <b className="text-heading">{rupiah(pagu.proses)}</b>
              </span>
              <span>
                <span className="text-muted">Sisa</span>{" "}
                <b
                  className={
                    pagu.diteruskan > pagu.paguSkpd
                      ? "text-danger-ink"
                      : "text-success-ink"
                  }
                >
                  {rupiah(pagu.paguSkpd - pagu.diteruskan)}
                </b>
              </span>
              <Link
                href="/pagu-skpd"
                className="ml-auto text-primary hover:underline"
              >
                Rincian per bidang →
              </Link>
            </>
          )}
        </div>
      )}
      <Card
        title={perlu.judul}
        action={
          <Link
            href="/pra-rka"
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary"
          >
            Semua PRA-RKA <ArrowRight size={14} />
          </Link>
        }
        bodyClass="overflow-x-auto"
      >
        <TabelPraRka rows={antrean} kosong={perlu.kosong} />
      </Card>
    </>
  );
}
