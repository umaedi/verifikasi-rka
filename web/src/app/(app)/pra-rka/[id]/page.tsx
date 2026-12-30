import { Printer } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlurPersetujuan } from "@/components/pra-rka/AlurPersetujuan";
import { PencocokanSipd, type Pencocokan } from "@/components/pra-rka/PencocokanSipd";
import { PraRkaHalaman } from "@/components/pra-rka/PraRkaHalaman";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { waktu } from "@/lib/format";
import { PERAN_LABEL } from "@/lib/peran";
import { bisaAjukan, bisaEdit, bisaHapus, bisaLihat, bisaPeriksa, milikOperator, STATUS_PRA_RKA, TAHAP, TAHUN_PRA_RKA, tahunBerjalan } from "@/lib/praRka";
import { muatPraRka } from "@/lib/praRkaData";
import { infoPagu } from "@/lib/pagu";
import { saranAiAktif } from "@/lib/saranAi";
import { identitasPemeriksa } from "@/lib/tandaTangan";

export const metadata = { title: "PRA-RKA" };

const AKSI = { buat: "Dibuat", ajukan: "Diajukan", setujui: "Disetujui", kembalikan: "Dikembalikan", ubah: "Diubah", pindah_tahun: "Dipindahkan tahun anggaran" } as const;

export default async function PraRkaPage({ params }: PageProps<"/pra-rka/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const data = await muatPraRka(id);
  if (!data || !bisaLihat(user, data.ref)) notFound();
  const ref = data.ref;
  const [catatan, riwayat] = await Promise.all([
    prisma.praRkaCatatan.findMany({ where: { praRkaId: id, versi: data.versi }, orderBy: { createdAt: "asc" } }),
    prisma.praRkaRiwayat.findMany({ where: { praRkaId: id }, orderBy: { createdAt: "desc" }, include: {
      actor: { select: { nama: true, role: true } },
      tandaTangan: { select: { id: true, nama: true, nip: true, jabatan: true, tahap: true, snapshotSha256: true } },
    } }),
  ]);
  const periksa = bisaPeriksa(user, ref);
  const ajukan = bisaAjukan(user, ref);
  // Kepala Bidang yang mengajukan membubuhkan tanda tangan tahap Kepala Bidang (D55)
  const ajukanKabid = ajukan && user.role === "kepala_bidang";
  const pencocokan = data.status === "DISETUJUI"
    ? await prisma.pencocokanSipd.findMany({
      where: { praRkaId: id }, orderBy: { createdAt: "desc" }, take: 10,
      select: { id: true, versi: true, fileName: true, status: true, hasil: true, galat: true, createdAt: true, uploadedBy: { select: { nama: true } } },
    })
    : [];
  const st = STATUS_PRA_RKA[data.status];
  const revisiDari = riwayat.find((r) => r.aksi === "kembalikan")?.dari ?? null;
  const sk = data.hierarki.find((h) => h.label === "Sub Kegiatan");

  return (
    <>
      <PageHeader
        crumbs={<><Link href={tahunBerjalan(data) ? "/pra-rka" : `/pra-rka?tahun=${data.tahun}`} className="hover:text-primary">PRA-RKA {data.tahun}</Link> / {data.skpd.nama}</>}
        title={sk ? `${sk.kode} ${sk.uraian}` : data.subKegiatanKode}
        subtitle={<span className="flex flex-wrap items-center gap-2"><Badge tone={st.tone}>{st.label}</Badge><span>{data.skpd.nama}</span>·<span>versi pengajuan {data.versi}</span></span>}
      />
      <div className="-mt-2 mb-4 flex justify-end">
        <Link href={`/cetak/pra-rka/${data.id}`} className="btn btn-primary"><Printer size={16} /> Cetak RKA</Link>
      </div>
      {!tahunBerjalan(data) && (
        <p className="mb-4 rounded-md bg-warning-soft px-4 py-2 text-sm text-warning-ink" role="status">
          Arsip PRA-RKA Tahun Anggaran {data.tahun}: hanya dapat dilihat, dicetak, dan diekspor. Penyusunan berjalan untuk tahun {TAHUN_PRA_RKA}.
        </p>
      )}
      <Card title="Alur persetujuan" className="mb-6">
        <AlurPersetujuan status={data.status} tahapRevisi={revisiDari} />
      </Card>

      <PraRkaHalaman
        key={data.updatedAt + data.status}
        data={data}
        bisaEdit={bisaEdit(user, ref)}
        bisaAjukan={ajukan}
        ajukanKabid={ajukanKabid}
        bisaHapus={bisaHapus(user, ref)}
        saranAi={saranAiAktif()}
        bisaPeriksa={periksa}
        tahap={TAHAP[data.status]?.label ?? null}
        catatan={catatan.map((c) => ({ id: c.id, target: c.target, isi: c.isi, tahap: c.tahap, versi: c.versi }))}
        penandaPemeriksa={periksa || ajukanKabid ? await identitasPemeriksa(prisma, user) : null}
        // angka pagu: Kepala SKPD, pemeriksa, admin; tidak untuk operator & Kepala Bidang (D48)
        pagu={["kepala_skpd", "verifikator_bapperida", "verifikator_bpkad", "admin"].includes(user.role)
          ? await infoPagu({ id: data.id, tahun: data.tahun, skpdId: data.skpd.id }) : null}
      />

      {data.status === "DISETUJUI" && (
        <PencocokanSipd
          praId={id}
          bisaUnggah={milikOperator(user, ref)}
          awal={pencocokan.map((p) => ({ ...p, createdAt: p.createdAt.toISOString(), hasil: p.hasil as Pencocokan["hasil"] }))}
        />
      )}

      <Card title="Riwayat" className="mt-6">
        <ol className="space-y-3">
          {riwayat.map((r) => (
            <li key={r.id} className="flex gap-3 text-sm">
              <span className="w-36 shrink-0 text-xs text-muted">{waktu(r.createdAt)}</span>
              <div>
                <p className="text-heading"><b>{AKSI[r.aksi as keyof typeof AKSI] ?? r.aksi}</b> oleh {r.actor.nama} <span className="text-muted">({PERAN_LABEL[r.actor.role]})</span>
                  {" "}→ <Badge tone={STATUS_PRA_RKA[r.ke].tone}>{STATUS_PRA_RKA[r.ke].label}</Badge> <span className="text-xs text-muted">v{r.versi}</span></p>
                {r.catatan && <p className="mt-0.5 whitespace-pre-line text-body">{r.catatan}</p>}
                {r.tandaTangan && (
                  <div className="mt-2 inline-flex items-center gap-3 rounded-md border border-line bg-white px-3 py-2">
                    {/* eslint-disable-next-line @next/next/no-img-element -- gambar privat, dilayani API ber-otorisasi */}
                    <img src={`/api/pra-rka/${id}/tanda-tangan/${r.tandaTangan.id}`} alt={`Tanda tangan ${r.tandaTangan.nama}`} className="h-14 w-auto" />
                    <div className="text-xs">
                      <p className="font-semibold text-heading">{r.tandaTangan.nama}</p>
                      <p className="text-muted">{r.tandaTangan.nip ? `NIP ${r.tandaTangan.nip}` : "tanpa NIP"}{r.tandaTangan.jabatan ? ` · ${r.tandaTangan.jabatan}` : ""}</p>
                      <p className="font-mono text-[10px] text-muted" title="SHA-256 snapshot isian versi yang ditandatangani">#{r.tandaTangan.snapshotSha256.slice(0, 12)}</p>
                      <Link href={`/v/${r.tandaTangan.id}`} className="text-primary hover:underline">Verifikasi tanda tangan</Link>
                    </div>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}
