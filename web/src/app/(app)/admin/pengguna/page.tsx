import { UserPlus } from "lucide-react";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { waktu } from "@/lib/format";
import { PERAN_LABEL, TONE_PERAN } from "@/lib/peran";

export const metadata = { title: "Pengguna" };

export default async function PenggunaPage({ searchParams }: PageProps<"/admin/pengguna">) {
  await requireUser(["admin"]);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const peran = typeof sp.peran === "string" && sp.peran in PERAN_LABEL ? (sp.peran as Role) : null;
  const where: Prisma.UserWhereInput = {
    ...(peran ? { role: peran } : {}),
    ...(q ? { OR: [{ nama: { contains: q, mode: "insensitive" } }, { nip: { startsWith: q.replace(/\s/g, "") } }, { skpd: { nama: { contains: q, mode: "insensitive" } } }] } : {}),
  };
  const users = await prisma.user.findMany({
    where, orderBy: [{ aktif: "desc" }, { role: "asc" }, { nama: "asc" }], take: 300,
    include: { skpd: { select: { nama: true } }, bidang: { select: { nama: true } } },
  });
  const now = new Date();
  return (
    <>
      <PageHeader
        title="Pengguna"
        subtitle="Akun lokal: masuk dengan NIP dan kata sandi. Operator dan Kepala Bidang hanya melihat PRA-RKA bidangnya; Kepala SKPD melihat seluruh bidang di SKPD-nya."
        action={<Link href="/admin/pengguna/baru" className="btn btn-primary"><UserPlus size={16} /> Tambah pengguna</Link>}
      />
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Cari nama, NIP, atau SKPD…" className="input !w-72" />
        <select name="peran" defaultValue={peran ?? ""} className="input !w-56">
          <option value="">Semua peran</option>
          {Object.entries(PERAN_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="btn btn-outline">Terapkan</button>
      </form>
      <Card bodyClass="overflow-x-auto">
        {users.length === 0 ? (
          <Empty>Belum ada pengguna yang cocok.</Empty>
        ) : (
          <table className="tbl">
            <thead><tr><th>Nama</th><th>Peran</th><th>SKPD / bidang</th><th>Status</th><th>Login terakhir</th><th /></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.aktif ? "" : "opacity-60"}>
                  <td>
                    <span className="font-semibold text-heading">{u.nama}</span>
                    <p className="font-mono text-xs text-muted">{u.nip ?? u.siaptubaId ?? "-"}</p>
                    {u.jabatan && <p className="text-xs text-muted">{u.jabatan}</p>}
                  </td>
                  <td><Badge tone={TONE_PERAN[u.role]}>{PERAN_LABEL[u.role]}</Badge></td>
                  <td className="text-sm">{u.skpd?.nama ?? <span className="text-muted">-</span>}{u.bidang && <p className="text-xs text-muted">{u.bidang.nama}</p>}</td>
                  <td className="space-x-1 text-xs">
                    {!u.aktif ? <Badge tone="secondary">Nonaktif</Badge>
                      : u.terkunciSampai && u.terkunciSampai > now ? <Badge tone="danger">Terkunci</Badge>
                      : u.wajibGantiSandi ? <Badge tone="warning">Sandi sementara</Badge>
                      : !u.passwordHash ? <Badge tone="secondary">{u.siaptubaId?.startsWith("dev-") ? "Akun dev" : "Tanpa sandi"}</Badge>
                      : <Badge tone="success">Aktif</Badge>}
                  </td>
                  <td className="text-xs whitespace-nowrap">{waktu(u.lastLoginAt)}</td>
                  <td><Link href={`/admin/pengguna/${u.id}`} className="btn btn-outline btn-sm">Ubah</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
