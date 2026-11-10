import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { waktu } from "@/lib/format";
import { PERAN_LABEL, TONE_PERAN } from "@/lib/peran";
import { FormPengguna, ResetSandi } from "../FormPengguna";

export const metadata = { title: "Ubah pengguna" };

export default async function UbahPenggunaPage({ params }: PageProps<"/admin/pengguna/[id]">) {
  const me = await requireUser(["admin"]);
  const { id } = await params;
  const u0 = await prisma.user.findUnique({ where: { id }, select: { skpdId: true } });
  const [u, skpd, bidang, log] = await Promise.all([
    prisma.user.findUnique({ where: { id } }),
    // SKPD nonaktif (tidak ada di SIPD) hanya ditampilkan bila masih dipakai akun ini
    prisma.skpd.findMany({
      where: { OR: [{ status: "aktif" }, ...(u0?.skpdId ? [{ id: u0.skpdId }] : [])] },
      orderBy: [{ urutan: "asc" }, { nama: "asc" }], select: { id: true, nama: true, status: true },
    }),
    prisma.bidang.findMany({ orderBy: [{ urutan: "asc" }, { nama: "asc" }], select: { id: true, skpdId: true, nama: true, aktif: true } }),
    prisma.auditLog.findMany({ where: { entity: "user", entityId: id }, orderBy: { createdAt: "desc" }, take: 8, include: { actor: { select: { nama: true } } } }),
  ]);
  if (!u) notFound();
  const terkunci = u.terkunciSampai && u.terkunciSampai > new Date();
  return (
    <>
      <PageHeader crumbs={<Link href="/admin/pengguna" className="hover:text-primary">Pengguna</Link>} title={u.nama}
        subtitle={<span className="flex items-center gap-2"><Badge tone={TONE_PERAN[u.role]}>{PERAN_LABEL[u.role]}</Badge>{u.nip && <span className="font-mono">NIP {u.nip}</span>}</span>} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Data akun">
          <FormPengguna awal={{ id: u.id, nip: u.nip, nama: u.nama, jabatan: u.jabatan, role: u.role, skpdId: u.skpdId, bidangId: u.bidangId, aktif: u.aktif }}
            skpd={skpd} bidang={bidang} diriSendiri={u.id === me.id} />
        </Card>
        <div className="space-y-6">
          <Card title="Kata sandi">
            <p className="mb-3 text-sm">
              {terkunci ? <span className="text-danger-ink">Terkunci sampai {waktu(u.terkunciSampai)} karena 5 kali gagal masuk. Reset untuk membukanya.</span>
                : u.wajibGantiSandi ? "Masih memakai kata sandi sementara."
                : u.passwordHash ? `Terakhir diubah ${waktu(u.sandiDiubahAt)}.`
                : "Belum punya kata sandi (akun SSO/dev). Isi NIP lalu reset untuk membuatnya."}
            </p>
            {u.id !== me.id ? <ResetSandi id={u.id} /> : <Link href="/akun/sandi" className="btn btn-outline">Ganti kata sandi Anda</Link>}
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
