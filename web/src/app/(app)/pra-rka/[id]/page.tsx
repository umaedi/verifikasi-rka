import Link from "next/link";
import { notFound } from "next/navigation";
import { AlurPersetujuan } from "@/components/pra-rka/AlurPersetujuan";
import { PraRkaHalaman } from "@/components/pra-rka/PraRkaHalaman";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { waktu } from "@/lib/format";
import { PERAN_LABEL } from "@/lib/peran";
import { bisaEdit, bisaLihat, bisaPeriksa, STATUS_PRA_RKA, TAHAP } from "@/lib/praRka";
import { muatPraRka } from "@/lib/praRkaData";

export const metadata = { title: "PRA-RKA" };

const AKSI = { buat: "Dibuat", ajukan: "Diajukan", setujui: "Disetujui", kembalikan: "Dikembalikan" } as const;

export default async function PraRkaPage({ params }: PageProps<"/pra-rka/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const data = await muatPraRka(id);
  if (!data || !bisaLihat(user, { skpdId: data.skpd.id, status: data.status })) notFound();
  const ref = { skpdId: data.skpd.id, status: data.status };
  const [pegawai, catatan, riwayat] = await Promise.all([
    prisma.pegawai.findMany({ where: { skpdId: data.skpd.id }, orderBy: { golongan: "desc" }, select: { nip: true, namaLengkap: true, jabatan: true } }),
    prisma.praRkaCatatan.findMany({ where: { praRkaId: id, versi: data.versi }, orderBy: { createdAt: "asc" } }),
    prisma.praRkaRiwayat.findMany({ where: { praRkaId: id }, orderBy: { createdAt: "desc" }, include: { actor: { select: { nama: true, role: true } } } }),
  ]);
  const st = STATUS_PRA_RKA[data.status];
  const revisiDari = riwayat.find((r) => r.aksi === "kembalikan")?.dari ?? null;
  const sk = data.hierarki.find((h) => h.label === "Sub Kegiatan");

  return (
    <>
      <PageHeader
        crumbs={<><Link href="/pra-rka" className="hover:text-primary">PRA-RKA {data.tahun}</Link> / {data.skpd.nama}</>}
        title={sk ? `${sk.kode} ${sk.uraian}` : data.subKegiatanKode}
        subtitle={<span className="flex flex-wrap items-center gap-2"><Badge tone={st.tone}>{st.label}</Badge><span>{data.skpd.nama}</span>·<span>versi pengajuan {data.versi}</span></span>}
      />
      <Card title="Alur persetujuan" className="mb-6">
        <AlurPersetujuan status={data.status} tahapRevisi={revisiDari} />
      </Card>

      <PraRkaHalaman
        key={data.updatedAt + data.status}
        data={data}
        bisaEdit={bisaEdit(user, ref)}
        bisaPeriksa={bisaPeriksa(user, ref)}
        tahap={TAHAP[data.status]?.nama ?? null}
        pegawai={pegawai}
        catatan={catatan.map((c) => ({ id: c.id, target: c.target, isi: c.isi, tahap: c.tahap, versi: c.versi }))}
      />

      <Card title="Riwayat" className="mt-6">
        <ol className="space-y-3">
          {riwayat.map((r) => (
            <li key={r.id} className="flex gap-3 text-sm">
              <span className="w-36 shrink-0 text-xs text-muted">{waktu(r.createdAt)}</span>
              <div>
                <p className="text-heading"><b>{AKSI[r.aksi as keyof typeof AKSI] ?? r.aksi}</b> oleh {r.actor.nama} <span className="text-muted">({PERAN_LABEL[r.actor.role]})</span>
                  {" "}→ <Badge tone={STATUS_PRA_RKA[r.ke].tone}>{STATUS_PRA_RKA[r.ke].label}</Badge> <span className="text-xs text-muted">v{r.versi}</span></p>
                {r.catatan && <p className="mt-0.5 whitespace-pre-line text-body">{r.catatan}</p>}
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}
