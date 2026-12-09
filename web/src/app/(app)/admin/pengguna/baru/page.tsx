import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FormPengguna } from "../FormPengguna";

export const metadata = { title: "Tambah pengguna" };

export default async function PenggunaBaruPage() {
  await requireUser(["admin"]);
  const [skpd, bidang] = await Promise.all([
    prisma.skpd.findMany({ where: { status: "aktif" }, orderBy: [{ urutan: "asc" }, { nama: "asc" }], select: { id: true, nama: true } }),
    prisma.bidang.findMany({ orderBy: [{ urutan: "asc" }, { nama: "asc" }], select: { id: true, skpdId: true, nama: true, aktif: true } }),
  ]);
  return (
    <>
      <PageHeader crumbs={<Link href="/admin/pengguna" className="hover:text-primary">Pengguna</Link>} title="Tambah pengguna"
        subtitle="Kata sandi sementara dibuat otomatis dan ditampilkan sekali. Pengguna wajib menggantinya saat pertama masuk." />
      <Card className="max-w-3xl"><FormPengguna awal={null} skpd={skpd} bidang={bidang} /></Card>
    </>
  );
}
