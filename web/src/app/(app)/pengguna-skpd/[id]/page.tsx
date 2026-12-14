import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { waktu } from "@/lib/format";
import { PERAN_KEPALA_SKPD, PERAN_LABEL, TONE_PERAN } from "@/lib/peran";
import { FormPengguna, ResetSandi } from "../../admin/pengguna/FormPengguna";

export const metadata = { title: "Ubah pengguna SKPD" };

export default async function UbahPenggunaSkpdPage({ params }: PageProps<"/pengguna-skpd/[id]">) {
  const me = await requireUser(["kepala_skpd"]);
  const { id } = await params;
  const u = await prisma.user.findUnique({ where: { id } });
  // hanya Operator SKPD & Kepala Bidang di SKPD sendiri (D54); selain itu 404 tanpa mengungkap akun
  if (!u || !me.skpdId || u.skpdId !== me.skpdId || u.id === me.id || !PERAN_KEPALA_SKPD.includes(u.role)) notFound();
  const [skpd, bidang, log] = await Promise.all([
    prisma.skpd.findUnique({ where: { id: me.skpdId }, select: { id: true, nama: true } }),
    prisma.bidang.findMany({ where: { skpdId: me.skpdId }, orderBy: [{ urutan: "asc" }, { nama: "asc" }], select: { id: true, skpdId: true, nama: true, aktif: true } }),
    prisma.auditLog.findMany({ where: { entity: "user", entityId: id }, orderBy: { createdAt: "desc" }, take: 8, include: { actor: { select: { nama: true } } } }),
  ]);
  const terkunci = u.terkunciSampai && u.terkunciSampai > new Date();
  return (
    <>
      <PageHeader crumbs={<Link href="/pengguna-skpd" className="hover:text-primary">Pengguna SKPD</Link>} title={u.nama}
        subtitle={<span className="flex items-center gap-2"><Badge tone={TONE_PERAN[u.role]}>{PERAN_LABEL[u.role]}</Badge>{u.nip && <span className="font-mono">NIP {u.nip}</span>}</span>} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Data akun">
          <FormPengguna awal={{ id: u.id, nip: u.nip, nama: u.nama, jabatan: u.jabatan, role: u.role, skpdId: u.skpdId, bidangId: u.bidangId, aktif: u.aktif }}
            skpd={skpd ? [skpd] : []} bidang={bidang} mode="skpd" />
          <p className="mt-4 text-xs text-muted">Akun tidak dihapus agar jejak PRA-RKA, persetujuan, dan tanda tangannya tetap utuh. Hapus centang &ldquo;Akun aktif&rdquo; untuk menonaktifkannya.</p>
        </Card>
        <div className="space-y-6">
          <Card title="Kata sandi">
            <p className="mb-3 text-sm">
              {terkunci ? <span className="text-danger-ink">Terkunci sampai {waktu(u.terkunciSampai)} karena 5 kali gagal masuk. Reset untuk membukanya.</span>
                : u.wajibGantiSandi ? "Masih memakai kata sandi sementara."
                : u.passwordHash ? `Terakhir diubah ${waktu(u.sandiDiubahAt)}.`
                : "Belum punya kata sandi. Reset untuk membuatnya."}
            </p>
            <ResetSandi id={u.id} />
          </Card>
          <Card title="Aktivitas akun">
            <ul className="space-y-2 text-xs">
              {log.length === 0 && <li className="text-muted">Belum ada aktivitas.</li>}
              {log.map((l) => (
                <li key={l.id} className="flex justify-between gap-3"><span><b className="text-heading">{l.action}</b> oleh {l.actor?.nama ?? "-"}</span><span className="text-muted">{waktu(l.createdAt)}</span></li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
