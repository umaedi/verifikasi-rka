import Link from "next/link";
import { FormPaguBidang } from "@/components/pagu/FormPagu";
import { Card, PageHeader, StatCard } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rupiah, waktu } from "@/lib/format";
import { ringkasPagu } from "@/lib/pagu";
import { TAHUN_PRA_RKA } from "@/lib/praRka";

export const metadata = { title: "Pagu Bidang" };

// Kepala SKPD membagi pagu SKPD (dari BAPPERIDA) ke bidang-bidangnya (D45).
export default async function PaguBidangPage() {
  const user = await requireUser(["kepala_skpd"]);
  const skpd = user.skpdId ? await prisma.skpd.findUnique({ where: { id: user.skpdId }, select: { nama: true } }) : null;
  if (!user.skpdId || !skpd) {
    return (<><PageHeader title="Pagu Bidang" /><Card><p className="text-danger-ink">Akun Anda belum dikaitkan dengan SKPD. Hubungi admin.</p></Card></>);
  }
  const r = await ringkasPagu(TAHUN_PRA_RKA, user.skpdId);
  // bidang nonaktif hanya ditampilkan bila masih punya pagu atau PRA-RKA
  const bidang = r.bidang.filter((b) => b.aktif || b.pagu != null || b.jumlahPraRka > 0);
  return (
    <>
      <PageHeader title={`Pagu Bidang ${TAHUN_PRA_RKA}`}
        subtitle={`Bagi pagu ${skpd.nama} ke setiap bidang. Operator bidang baru dapat menyusun PRA-RKA setelah pagu bidangnya diisi, dan total PRA-RKA bidang tidak boleh melebihi pagunya.`} />
      {r.paguSkpd == null ? (
        <Card><p className="text-sm text-warning-ink">Pagu {skpd.nama} tahun {TAHUN_PRA_RKA} belum ditetapkan BAPPERIDA. Pembagian ke bidang dapat diisi setelah pagu ditetapkan.</p></Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard label="Pagu SKPD (BAPPERIDA)" value={rupiah(r.paguSkpd)} hint={r.diperbarui ? `ditetapkan ${waktu(r.diperbarui)}` : undefined} />
            <StatCard label="Dibagi ke bidang" value={rupiah(r.teralokasi)} hint={`belum dibagi ${rupiah(r.paguSkpd - r.teralokasi)}`} />
            <StatCard label="Total PRA-RKA disusun" value={rupiah(r.terpakai)} hint={`sisa pagu SKPD ${rupiah(r.paguSkpd - r.terpakai)}`} />
          </div>
          {r.catatan && <p className="mb-4 rounded-md bg-info-soft px-4 py-2 text-sm text-info-ink">Catatan BAPPERIDA: {r.catatan}</p>}
          {r.terpakaiTanpaBidang > 0 && (
            <p className="mb-4 rounded-md bg-warning-soft px-4 py-2 text-xs text-warning-ink">
              {rupiah(r.terpakaiTanpaBidang)} berasal dari PRA-RKA lama yang belum punya bidang; dihitung ke pagu SKPD, tidak ke bidang mana pun.
            </p>
          )}
          <Card title="Pembagian per bidang">
            {bidang.length === 0
              ? <p className="text-sm text-muted">Belum ada bidang. <Link href="/bidang" className="text-primary underline">Tambahkan bidang</Link> terlebih dahulu.</p>
              : <FormPaguBidang paguSkpd={r.paguSkpd} bidang={bidang} />}
          </Card>
        </>
      )}
    </>
  );
}
