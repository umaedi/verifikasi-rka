import { ArrowRight, CircleAlert, FileCheck2, FileUp, Gauge } from "lucide-react";
import Link from "next/link";
import { Badge, Card, Empty, PageHeader, StatCard } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { STATUS_DOKUMEN, waktu } from "@/lib/format";
import { LANGKAH } from "@/lib/progress";

export const metadata = { title: "Beranda" };

export default async function Beranda() {
  const user = await requireUser();
  const [docs, agg, total] = await Promise.all([
    prisma.document.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { uploadedBy: { select: { nama: true } } },
    }),
    prisma.document.aggregate({
      where: { skor: { not: null } },
      _avg: { skor: true },
      _sum: { jumlahE: true },
      _count: true,
    }),
    prisma.document.count(),
  ]);

  return (
    <>
      <PageHeader
        title={`Selamat datang, ${user.nama.split(" ")[0]}`}
        subtitle="Pantau hasil verifikasi DPPA/RKA-SKPD terhadap kodefikasi dan nomenklatur Kepmendagri."
        action={<Link href="/unggah" className="btn btn-primary"><FileUp size={16} /> Unggah dokumen</Link>}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={<FileUp size={20} />} label="Dokumen diunggah" value={total} />
        <StatCard tone="success" icon={<FileCheck2 size={20} />} label="Selesai diverifikasi" value={agg._count} />
        <StatCard tone="info" icon={<Gauge size={20} />} label="Rata-rata skor" value={agg._avg.skor ? Math.round(agg._avg.skor) : "-"} />
        <StatCard tone="danger" icon={<CircleAlert size={20} />} label="Total temuan Error" value={agg._sum.jumlahE ?? 0} />
      </div>

      {total === 0 && (
        <Card title="Mulai dari sini" className="mb-6">
          <ol className="grid gap-4 md:grid-cols-5">
            {LANGKAH.map((l, i) => (
              <li key={l.kode}>
                <p className="font-semibold text-heading">{i + 1}. {l.label}</p>
                <p className="text-xs">{l.penjelasan}</p>
              </li>
            ))}
          </ol>
          <Link href="/cara-kerja" className="mt-4 inline-flex items-center gap-1 font-semibold text-primary">
            Pelajari cara kerja verifikasi <ArrowRight size={14} />
          </Link>
        </Card>
      )}

      <Card title="Dokumen terbaru" bodyClass="overflow-x-auto">
        {docs.length === 0 ? (
          <Empty>Belum ada dokumen. Unggah DPPA/RKA pertama Anda.</Empty>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Dokumen</th><th>Sub kegiatan</th><th>Status</th><th className="text-right">Skor</th>
                <th className="text-center">E</th><th className="text-center">W</th><th className="text-center">I</th>
                <th>Diunggah</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => {
                const st = STATUS_DOKUMEN[d.status];
                return (
                  <tr key={d.id}>
                    <td className="min-w-[220px]">
                      <Link href={`/dokumen/${d.id}`} className="font-semibold text-primary hover:underline">{d.fileName}</Link>
                      <p className="text-xs text-muted">{d.jenis} TA {d.tahunAnggaran}{d.skpd ? ` · ${d.skpd}` : ""}</p>
                    </td>
                    <td className="min-w-[200px] text-xs">
                      {d.subKegiatanKode && <span className="font-mono text-heading">{d.subKegiatanKode}</span>}
                      <p className="line-clamp-2">{d.subKegiatanUraian ?? "-"}</p>
                    </td>
                    <td><Badge tone={st.tone}>{st.label}</Badge></td>
                    <td className="text-right font-semibold text-heading">{d.skor ?? "-"}</td>
                    <td className="text-center text-danger-ink">{d.skor !== null ? d.jumlahE : ""}</td>
                    <td className="text-center text-warning-ink">{d.skor !== null ? d.jumlahW : ""}</td>
                    <td className="text-center text-info-ink">{d.skor !== null ? d.jumlahI : ""}</td>
                    <td className="text-xs whitespace-nowrap">{d.uploadedBy.nama}<br /><span className="text-muted">{waktu(d.createdAt)}</span></td>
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
