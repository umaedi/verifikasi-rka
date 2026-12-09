import Link from "next/link";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { BarisBidang, TambahBidang } from "@/components/bidang/KelolaBidang";
import { FormSkpd } from "./Formulir";

export const metadata = { title: "SKPD & Bidang" };

export default async function SkpdPage({ searchParams }: PageProps<"/admin/skpd">) {
  await requireUser(["admin"]);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const pilihId = typeof sp.id === "string" ? Number(sp.id) : null;
  const daftar = await prisma.skpd.findMany({
    where: q ? { OR: [{ nama: { contains: q, mode: "insensitive" } }, { kode: { startsWith: q } }] } : {},
    orderBy: [{ urutan: "asc" }, { nama: "asc" }],
    include: { _count: { select: { bidang: true, users: true, praRka: true } } },
  });
  const pilih = pilihId ? await prisma.skpd.findUnique({
    where: { id: pilihId },
    include: { bidang: { orderBy: [{ aktif: "desc" }, { urutan: "asc" }, { nama: "asc" }], include: { _count: { select: { users: true, praRka: true } } } } },
  }) : null;
  const baru = sp.baru === "1";

  return (
    <>
      <PageHeader title="SKPD & Bidang" subtitle="Data organisasi milik aplikasi ini (tidak lagi disinkron dari SIAPTUBA). Bidang menentukan PRA-RKA yang dapat dilihat operator dan kepala bidang."
        action={<Link href="/admin/skpd?baru=1" className="btn btn-primary">Tambah SKPD</Link>} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_460px]">
        <Card bodyClass="p-0">
          <form className="flex gap-2 border-b border-line p-4">
            <input name="q" defaultValue={q} placeholder="Cari nama atau kode SKPD…" className="input" />
            <button className="btn btn-outline">Cari</button>
          </form>
          <div className="max-h-[70vh] overflow-y-auto">
            <table className="tbl text-sm">
              <thead><tr><th>SKPD</th><th className="text-right">Bidang</th><th className="text-right">Akun</th><th className="text-right">PRA-RKA</th></tr></thead>
              <tbody>
                {daftar.map((s) => (
                  <tr key={s.id} className={s.id === pilihId ? "bg-primary-soft/50" : ""}>
                    <td>
                      <Link href={`/admin/skpd?id=${s.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className="font-semibold text-primary hover:underline">{s.nama}</Link>
                      <p className="font-mono text-xs text-muted">{s.kode}{s.kodeDummy && <span className="ml-1 text-warning-ink">(dummy)</span>}{s.status !== "aktif" && <span className="ml-1">· nonaktif</span>}</p>
                    </td>
                    <td className="text-right">{s._count.bidang || <span className="text-warning-ink">0</span>}</td>
                    <td className="text-right">{s._count.users}</td>
                    <td className="text-right">{s._count.praRka}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="space-y-6 xl:sticky xl:top-6 xl:self-start">
          {baru && <Card title="Tambah SKPD"><FormSkpd awal={null} /></Card>}
          {pilih ? (
            <>
              <Card title={pilih.nama} action={<Badge tone={pilih.status === "aktif" ? "success" : "secondary"}>{pilih.status}</Badge>}>
                <FormSkpd key={pilih.id} awal={pilih} />
              </Card>
              <Card title={`Bidang (${pilih.bidang.length})`}>
                <div className="space-y-3">
                  <TambahBidang skpdId={pilih.id} />
                  {pilih.bidang.length === 0 && <p className="text-sm text-muted">Belum ada bidang. Operator dan kepala bidang SKPD ini belum dapat dibuat sebelum bidangnya ada.</p>}
                  <ul className="space-y-2">
                    {pilih.bidang.map((b) => <BarisBidang key={`${b.id}-${b.nama}-${b.aktif}`} b={{ id: b.id, nama: b.nama, aktif: b.aktif, users: b._count.users, praRka: b._count.praRka }} />)}
                  </ul>
                </div>
              </Card>
            </>
          ) : !baru && <Card><p className="text-sm text-muted">Pilih SKPD untuk mengubah datanya dan mengelola bidang.</p></Card>}
        </div>
      </div>
    </>
  );
}
