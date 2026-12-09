import Link from "next/link";
import { Card, PageHeader, StatCard } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rupiah, waktu } from "@/lib/format";
import { ringkasPagu } from "@/lib/pagu";
import { TAHUN_PRA_RKA } from "@/lib/praRka";

export const metadata = { title: "Pagu SKPD" };

// Hanya Kepala SKPD yang melihat pagu & pemakaiannya di lingkungan SKPD (D48).
export default async function PaguSkpdSayaPage() {
  const user = await requireUser(["kepala_skpd"]);
  const skpd = user.skpdId ? await prisma.skpd.findUnique({ where: { id: user.skpdId }, select: { nama: true } }) : null;
  if (!user.skpdId || !skpd) {
    return (<><PageHeader title="Pagu SKPD" /><Card><p className="text-danger-ink">Akun Anda belum dikaitkan dengan SKPD. Hubungi admin.</p></Card></>);
  }
  const r = await ringkasPagu(TAHUN_PRA_RKA, user.skpdId);
  const bidang = r.bidang.filter((b) => b.aktif || b.jumlah > 0);
  const sisa = r.paguSkpd == null ? null : r.paguSkpd - r.diteruskan;
  const lebihSusun = r.paguSkpd != null && r.diteruskan + r.proses > r.paguSkpd;
  return (
    <>
      <PageHeader title={`Pagu ${skpd.nama} ${TAHUN_PRA_RKA}`}
        subtitle="Bidang menyusun PRA-RKA tanpa pembagian pagu. Anda dapat mengubah atau menghapus PRA-RKA bidang, dan persetujuan Anda ditolak bila total yang diteruskan ke BAPPERIDA melebihi pagu. Angka di halaman ini hanya terlihat oleh Kepala SKPD." />
      {r.paguSkpd == null ? (
        <Card><p className="text-sm text-warning-ink">Pagu tahun {TAHUN_PRA_RKA} belum ditetapkan BAPPERIDA. Bidang belum dapat menyusun PRA-RKA sampai pagu ditetapkan.</p></Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Pagu SKPD (BAPPERIDA)" value={rupiah(r.paguSkpd)} hint={r.diperbarui ? `ditetapkan ${waktu(r.diperbarui)}` : undefined} />
            <StatCard label="Sudah diteruskan" value={rupiah(r.diteruskan)} hint="ke BAPPERIDA / BPKAD / disetujui" />
            <StatCard label="Dalam proses SKPD" value={rupiah(r.proses)} hint="draft, Kepala Bidang, menunggu Anda" />
            <StatCard label="Sisa pagu" value={rupiah(sisa!)} hint="pagu − sudah diteruskan" />
          </div>
          {r.catatan && <p className="mb-4 rounded-md bg-info-soft px-4 py-2 text-sm text-info-ink">Catatan BAPPERIDA: {r.catatan}</p>}
          {lebihSusun && (
            <p className="mb-4 rounded-md bg-warning-soft px-4 py-2 text-sm text-warning-ink">
              Total yang sudah diteruskan dan yang masih disusun ({rupiah(r.diteruskan + r.proses)}) melebihi pagu sebesar {rupiah(r.diteruskan + r.proses - r.paguSkpd)}.
              Ubah atau hapus PRA-RKA bidang sebelum meneruskannya.
            </p>
          )}
          <Card title="Pemakaian per bidang" action={<Link href="/pra-rka" className="text-sm font-semibold text-primary">Daftar PRA-RKA →</Link>} bodyClass="overflow-x-auto">
            <table className="tbl text-sm">
              <thead><tr><th>Bidang</th><th className="text-right">PRA-RKA</th><th className="text-right">Dalam proses</th><th className="text-right">Sudah diteruskan</th></tr></thead>
              <tbody>
                {bidang.map((b) => (
                  <tr key={b.id} className={b.aktif ? "" : "opacity-60"}>
                    <td className="font-semibold text-heading">{b.nama}{!b.aktif && <span className="ml-1 text-xs font-normal text-muted">(nonaktif)</span>}</td>
                    <td className="text-right">{b.jumlah}</td>
                    <td className="text-right whitespace-nowrap">{rupiah(b.proses)}</td>
                    <td className="text-right whitespace-nowrap">{rupiah(b.diteruskan)}</td>
                  </tr>
                ))}
                {r.tanpaBidang.jumlah > 0 && (
                  <tr className="text-muted">
                    <td>PRA-RKA lama tanpa bidang</td>
                    <td className="text-right">{r.tanpaBidang.jumlah}</td>
                    <td className="text-right whitespace-nowrap">{rupiah(r.tanpaBidang.proses)}</td>
                    <td className="text-right whitespace-nowrap">{rupiah(r.tanpaBidang.diteruskan)}</td>
                  </tr>
                )}
                {bidang.length === 0 && r.tanpaBidang.jumlah === 0 && (
                  <tr><td colSpan={4} className="py-6 text-center text-muted">Belum ada bidang. <Link href="/bidang" className="text-primary underline">Tambahkan bidang</Link>.</td></tr>
                )}
              </tbody>
              <tfoot>
                <tr className="bg-page font-semibold text-heading">
                  <td>Total</td><td className="text-right">{r.jumlah}</td>
                  <td className="text-right whitespace-nowrap">{rupiah(r.proses)}</td><td className="text-right whitespace-nowrap">{rupiah(r.diteruskan)}</td>
                </tr>
              </tfoot>
            </table>
          </Card>
        </>
      )}
    </>
  );
}
