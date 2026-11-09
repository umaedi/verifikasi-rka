import { PilihSubKegiatan } from "@/components/pra-rka/PilihSubKegiatan";
import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rupiah } from "@/lib/format";
import { bidangSkpd, TAHUN_PRA_RKA } from "@/lib/praRka";

export const metadata = { title: "Susun PRA-RKA" };

export default async function BaruPage() {
  const user = await requireUser(["operator_skpd"]);
  const [skpd, bidang] = await Promise.all([
    user.skpdId ? prisma.skpd.findUnique({ where: { id: user.skpdId } }) : null,
    user.bidangId ? prisma.bidang.findUnique({ where: { id: user.bidangId } }) : null,
  ]);
  const [paguSkpd, paguBidang, terpakai] = bidang ? await Promise.all([
    prisma.paguSkpd.findUnique({ where: { tahun_skpdId: { tahun: TAHUN_PRA_RKA, skpdId: bidang.skpdId } } }),
    prisma.paguBidang.findUnique({ where: { tahun_bidangId: { tahun: TAHUN_PRA_RKA, bidangId: bidang.id } } }),
    prisma.praRka.aggregate({ where: { tahun: TAHUN_PRA_RKA, bidangId: bidang.id }, _sum: { totalAnggaran: true } }),
  ]) : [null, null, null];
  const organisasiSiap = skpd && bidang && bidang.skpdId === skpd.id && bidang.aktif;
  const siap = organisasiSiap && paguSkpd && paguBidang;
  const sisa = paguBidang ? Number(paguBidang.nilai) - Number(terpakai?._sum.totalAnggaran ?? 0) : null;
  return (
    <>
      <PageHeader title={`Susun PRA-RKA ${TAHUN_PRA_RKA}`} subtitle="Satu PRA-RKA untuk satu sub kegiatan. Setelah dibuat, lengkapi indikator dan rincian belanja, jalankan pra-cek, lalu ajukan ke BAPPERIDA." />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <Card title="Pilih sub kegiatan">
          {siap ? <PilihSubKegiatan />
            : !organisasiSiap ? <p className="text-danger-ink">Akun Anda belum dikaitkan dengan SKPD dan bidang aktif. Hubungi admin.</p>
            : !paguSkpd ? <p className="text-warning-ink">Pagu {skpd!.nama} tahun {TAHUN_PRA_RKA} belum ditetapkan BAPPERIDA. PRA-RKA dapat disusun setelah pagu ditetapkan dan dibagi ke bidang.</p>
            : <p className="text-warning-ink">Pagu {bidang!.nama} belum dibagi Kepala SKPD. Minta Kepala SKPD mengisi menu Pagu Bidang.</p>}
        </Card>
        <Card title="SKPD">
          {skpd && (
            <dl className="space-y-2 text-sm">
              <div><dt className="text-xs text-muted">Nama</dt><dd className="font-semibold text-heading">{skpd.nama}</dd></div>
              <div><dt className="text-xs text-muted">Bidang penyusun</dt><dd className="text-heading">{bidang?.nama ?? "-"}</dd></div>
              <div><dt className="text-xs text-muted">Pagu bidang {TAHUN_PRA_RKA}</dt><dd className="font-semibold text-heading">{paguBidang ? rupiah(paguBidang.nilai) : "belum dibagi"}</dd></div>
              {sisa != null && <div><dt className="text-xs text-muted">Sisa pagu bidang</dt><dd className={`font-semibold ${sisa < 0 ? "text-danger-ink" : "text-success-ink"}`}>{rupiah(sisa)}</dd></div>}
              <div><dt className="text-xs text-muted">Kode SKPD</dt><dd className="font-mono">{skpd.kode}{skpd.kodeDummy && <span className="ml-2 text-xs text-warning-ink">(dummy)</span>}</dd></div>
              <div><dt className="text-xs text-muted">Bidang urusan</dt><dd>{bidangSkpd(skpd.kode).join(", ") || "-"}</dd></div>
            </dl>
          )}
        </Card>
      </div>
    </>
  );
}
