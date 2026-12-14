import { UserPlus } from "lucide-react";
import Link from "next/link";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { waktu } from "@/lib/format";
import { PERAN_KEPALA_SKPD, PERAN_LABEL, TONE_PERAN } from "@/lib/peran";

export const metadata = { title: "Pengguna SKPD" };

// Kepala SKPD mengelola akun Operator SKPD & Kepala Bidang di SKPD-nya (D54); admin di /admin/pengguna.
export default async function PenggunaSkpdPage() {
  const me = await requireUser(["kepala_skpd"]);
  if (!me.skpdId) {
    return (
      <>
        <PageHeader title="Pengguna SKPD" />
        <Card><p className="text-danger-ink">Akun Anda belum dikaitkan dengan SKPD. Hubungi admin aplikasi.</p></Card>
      </>
    );
  }
  const [skpd, users, bidangAktif] = await Promise.all([
    prisma.skpd.findUnique({ where: { id: me.skpdId }, select: { nama: true } }),
    prisma.user.findMany({
      where: { skpdId: me.skpdId }, orderBy: [{ aktif: "desc" }, { bidang: { nama: "asc" } }, { role: "asc" }, { nama: "asc" }],
      include: { bidang: { select: { nama: true } } },
    }),
    prisma.bidang.count({ where: { skpdId: me.skpdId, aktif: true } }),
  ]);
  const now = new Date();
  return (
    <>
      <PageHeader
        title={`Pengguna ${skpd?.nama ?? ""}`}
        subtitle="Tambah, ubah, atau nonaktifkan akun Operator SKPD dan Kepala Bidang di SKPD Anda. Akun Kepala SKPD dan akun di luar SKPD dikelola admin aplikasi."
        action={bidangAktif > 0 && <Link href="/pengguna-skpd/baru" className="btn btn-primary"><UserPlus size={16} /> Tambah pengguna</Link>}
      />
      {bidangAktif === 0 && (
        <p className="mb-4 rounded-md bg-warning-soft px-4 py-2 text-sm text-warning-ink">
          SKPD Anda belum punya bidang aktif. <Link href="/bidang" className="underline">Tambahkan bidang</Link> sebelum membuat akun operator atau kepala bidang.
        </p>
      )}
      <Card bodyClass="overflow-x-auto">
        {users.length === 0 ? (
          <Empty>Belum ada pengguna di SKPD ini.</Empty>
        ) : (
          <table className="tbl">
            <thead><tr><th>Nama</th><th>Peran</th><th>Bidang</th><th>Status</th><th>Login terakhir</th><th /></tr></thead>
            <tbody>
              {users.map((u) => {
                const kelola = u.id !== me.id && PERAN_KEPALA_SKPD.includes(u.role);
                return (
                  <tr key={u.id} className={u.aktif ? "" : "opacity-60"}>
                    <td>
                      <span className="font-semibold text-heading">{u.nama}</span>
                      <p className="font-mono text-xs text-muted">{u.nip ?? "-"}</p>
                      {u.jabatan && <p className="text-xs text-muted">{u.jabatan}</p>}
                    </td>
                    <td><Badge tone={TONE_PERAN[u.role]}>{PERAN_LABEL[u.role]}</Badge></td>
                    <td className="text-sm">{u.bidang?.nama ?? <span className="text-muted">-</span>}</td>
                    <td className="space-x-1 text-xs">
                      {!u.aktif ? <Badge tone="secondary">Nonaktif</Badge>
                        : u.terkunciSampai && u.terkunciSampai > now ? <Badge tone="danger">Terkunci</Badge>
                        : u.wajibGantiSandi ? <Badge tone="warning">Sandi sementara</Badge>
                        : <Badge tone="success">Aktif</Badge>}
                    </td>
                    <td className="text-xs whitespace-nowrap">{waktu(u.lastLoginAt)}</td>
                    <td>
                      {kelola ? <Link href={`/pengguna-skpd/${u.id}`} className="btn btn-outline btn-sm">Ubah</Link>
                        : <span className="text-xs text-muted">{u.id === me.id ? "Akun Anda" : "Dikelola admin"}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
