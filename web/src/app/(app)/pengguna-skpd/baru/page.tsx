import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FormPengguna } from "../../admin/pengguna/FormPengguna";

export const metadata = { title: "Tambah pengguna SKPD" };

export default async function PenggunaSkpdBaruPage() {
  const me = await requireUser(["kepala_skpd"]);
  if (!me.skpdId) notFound();
  const [skpd, bidang] = await Promise.all([
    prisma.skpd.findUnique({ where: { id: me.skpdId }, select: { id: true, nama: true } }),
    prisma.bidang.findMany({ where: { skpdId: me.skpdId }, orderBy: [{ urutan: "asc" }, { nama: "asc" }], select: { id: true, skpdId: true, nama: true, aktif: true } }),
  ]);
  if (!skpd) notFound();
  return (
    <>
      <PageHeader crumbs={<Link href="/pengguna-skpd" className="hover:text-primary">Pengguna SKPD</Link>} title="Tambah pengguna"
        subtitle="Masukkan NIP lalu klik Data pegawai untuk mengisi nama dan jabatan dari SIAPTUBA. Kata sandi sementara dibuat otomatis dan ditampilkan sekali; serahkan langsung kepada pegawai yang bersangkutan." />
      <Card className="max-w-3xl"><FormPengguna awal={null} skpd={[skpd]} bidang={bidang} mode="skpd" /></Card>
    </>
  );
}
