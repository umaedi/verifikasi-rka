import { PilihSubKegiatan } from "@/components/pra-rka/PilihSubKegiatan";
import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { bidangSkpd, TAHUN_PRA_RKA } from "@/lib/praRka";

export const metadata = { title: "Susun PRA-RKA" };

export default async function BaruPage() {
  const user = await requireUser(["operator_skpd", "kepala_bidang"]);
  const [skpd, bidang] = await Promise.all([
    user.skpdId ? prisma.skpd.findUnique({ where: { id: user.skpdId } }) : null,
    user.bidangId ? prisma.bidang.findUnique({ where: { id: user.bidangId } }) : null,
  ]);
  // hanya keberadaan pagu SKPD yang diperiksa; nilainya tidak ditampilkan ke bidang (D48)
  const paguAda = skpd ? (await prisma.paguSkpd.count({ where: { tahun: TAHUN_PRA_RKA, skpdId: skpd.id } })) > 0 : false;
  const organisasiSiap = skpd && bidang && bidang.skpdId === skpd.id && bidang.aktif;
  const siap = organisasiSiap && paguAda;
  return (
    <>
      <PageHeader title={`Susun PRA-RKA ${TAHUN_PRA_RKA}`} subtitle="Satu PRA-RKA untuk satu sub kegiatan. Setelah dibuat, lengkapi indikator dan rincian belanja, jalankan pra-cek, lalu ajukan untuk disetujui berjenjang sampai BPKAD." />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <Card title="Pilih sub kegiatan">
          {siap ? <PilihSubKegiatan />
            : !organisasiSiap ? <p className="text-danger-ink">Akun Anda belum dikaitkan dengan SKPD dan bidang aktif. Hubungi admin.</p>
            : <p className="text-warning-ink">Pagu {skpd!.nama} tahun {TAHUN_PRA_RKA} belum ditetapkan BAPPERIDA. PRA-RKA dapat disusun setelah pagu ditetapkan.</p>}
        </Card>
        <Card title="SKPD">
          {skpd && (
            <dl className="space-y-2 text-sm">
              <div><dt className="text-xs text-muted">Nama</dt><dd className="font-semibold text-heading">{skpd.nama}</dd></div>
              <div><dt className="text-xs text-muted">Bidang penyusun</dt><dd className="text-heading">{bidang?.nama ?? "-"}</dd></div>
              <div><dt className="text-xs text-muted">Kode SKPD</dt><dd className="font-mono">{skpd.kode}{skpd.kodeDummy && <span className="ml-2 text-xs text-warning-ink">(dummy)</span>}</dd></div>
              <div><dt className="text-xs text-muted">Bidang urusan</dt><dd>{bidangSkpd(skpd.kode).join(", ") || "-"}</dd></div>
            </dl>
          )}
        </Card>
      </div>
    </>
  );
}
