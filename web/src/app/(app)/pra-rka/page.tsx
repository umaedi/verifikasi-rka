import { FilePlus2 } from "lucide-react";
import Link from "next/link";
import { TabelPraRka } from "@/components/pra-rka/TabelPraRka";
import { Card, PageHeader } from "@/components/ui";
import type { PraRkaStatus } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { bisaHapus, lingkupDaftar, STATUS_PRA_RKA, TAHUN_PRA_RKA } from "@/lib/praRka";

export const metadata = { title: "Daftar PRA-RKA" };

const SUBJUDUL: Partial<Record<string, string>> = {
  operator_skpd: "PRA-RKA yang disusun bidang Anda.",
  kepala_bidang: "PRA-RKA yang disusun bidang Anda.",
  kepala_skpd: "PRA-RKA seluruh bidang di SKPD Anda.",
};

export default async function DaftarPage({ searchParams }: PageProps<"/pra-rka">) {
  const user = await requireUser();
  const { status, dihapus } = await searchParams;
  const pilih = typeof status === "string" && status in STATUS_PRA_RKA ? (status as PraRkaStatus) : null;
  const lingkup = { tahun: TAHUN_PRA_RKA, ...lingkupDaftar(user) };
  const [rows, hitung] = await Promise.all([
    prisma.praRka.findMany({
      where: { ...lingkup, ...(pilih ? { status: pilih } : {}) },
      orderBy: { updatedAt: "desc" },
      include: { skpd: { select: { nama: true } }, bidang: { select: { nama: true } } },
    }),
    prisma.praRka.groupBy({ by: ["status"], where: lingkup, _count: { _all: true } }),
  ]);
  const bolehHapus = rows.filter((r) => bisaHapus(user, r)).map((r) => r.id);
  const n = Object.fromEntries(hitung.map((h) => [h.status, h._count._all]));
  const semua = hitung.reduce((s, h) => s + h._count._all, 0);
  return (
    <>
      <PageHeader
        title={`Daftar PRA-RKA ${TAHUN_PRA_RKA}`}
        subtitle={SUBJUDUL[user.role] ?? "PRA-RKA yang sudah diajukan SKPD."}
        action={(user.role === "operator_skpd" || user.role === "kepala_bidang") && <Link href="/pra-rka/baru" className="btn btn-primary"><FilePlus2 size={16} /> Susun PRA-RKA</Link>}
      />
      {dihapus === "1" && <p className="mb-4 rounded-md bg-success-soft px-4 py-2 text-sm text-success-ink" role="status">{user.role === "kepala_skpd" ? "PRA-RKA dihapus; bidang penyusun diberi tahu." : "Draft PRA-RKA dihapus."}</p>}
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/pra-rka" className={`btn btn-sm ${pilih ? "btn-outline" : "btn-primary"}`}>Semua ({semua})</Link>
        {(Object.keys(STATUS_PRA_RKA) as PraRkaStatus[])
          // tahap internal SKPD (draft, persetujuan Kepala Bidang/SKPD) tidak relevan bagi pemeriksa
          .filter((s) => ["operator_skpd", "kepala_bidang", "kepala_skpd", "admin"].includes(user.role)
            || !["DRAFT", "DIAJUKAN_KABID", "DIAJUKAN_KADIS"].includes(s))
          .map((s) => (
            <Link key={s} href={`/pra-rka?status=${s}`} className={`btn btn-sm ${pilih === s ? "btn-primary" : "btn-outline"}`}>
              {STATUS_PRA_RKA[s].label} ({n[s] ?? 0})
            </Link>
          ))}
      </div>
      <Card bodyClass="overflow-x-auto">
        <TabelPraRka rows={rows} hapus={["operator_skpd", "kepala_bidang", "kepala_skpd"].includes(user.role) ? { ids: bolehHapus, perluAlasan: user.role === "kepala_skpd" } : undefined} kosong={user.role === "operator_skpd" ? "Belum ada PRA-RKA. Mulai dengan Susun PRA-RKA." : "Belum ada PRA-RKA untuk filter ini."} />
      </Card>
    </>
  );
}
