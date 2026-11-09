import { BarisBidang, TambahBidang } from "@/components/bidang/KelolaBidang";
import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PERAN_LABEL } from "@/lib/peran";

export const metadata = { title: "Bidang" };

// Kepala SKPD mengelola bidang SKPD-nya sendiri; admin tetap dapat melakukannya di /admin/skpd.
export default async function BidangPage() {
  const user = await requireUser(["kepala_skpd"]);
  const skpd = user.skpdId ? await prisma.skpd.findUnique({
    where: { id: user.skpdId },
    include: {
      bidang: {
        orderBy: [{ aktif: "desc" }, { urutan: "asc" }, { nama: "asc" }],
        include: {
          _count: { select: { users: true, praRka: true } },
          users: { where: { aktif: true }, orderBy: [{ role: "asc" }, { nama: "asc" }], select: { id: true, nama: true, role: true } },
        },
      },
    },
  }) : null;
  if (!skpd) {
    return (
      <>
        <PageHeader title="Bidang" />
        <Card><p className="text-danger-ink">Akun Anda belum dikaitkan dengan SKPD. Hubungi admin aplikasi.</p></Card>
      </>
    );
  }
  const aktif = skpd.bidang.filter((b) => b.aktif).length;
  return (
    <>
      <PageHeader
        title={`Bidang ${skpd.nama}`}
        subtitle="Bidang menentukan PRA-RKA yang dapat dilihat operator dan kepala bidang: masing-masing hanya melihat PRA-RKA bidangnya. Akun operator dan kepala bidang dibuat oleh admin aplikasi."
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card title={`Daftar bidang (${aktif} aktif${skpd.bidang.length > aktif ? `, ${skpd.bidang.length - aktif} nonaktif` : ""})`}>
          {skpd.bidang.length === 0 ? (
            <p className="text-sm text-muted">Belum ada bidang. Tambahkan bidang agar admin dapat membuat akun operator dan kepala bidang SKPD ini.</p>
          ) : (
            <ul className="space-y-3">
              {skpd.bidang.map((b) => (
                <BarisBidang key={`${b.id}-${b.nama}-${b.aktif}`} b={{ id: b.id, nama: b.nama, aktif: b.aktif, users: b._count.users, praRka: b._count.praRka }}>
                  {b.users.length > 0 && (
                    <p className="mt-2 border-t border-line pt-2 text-xs text-muted">
                      {b.users.map((u) => `${u.nama} (${PERAN_LABEL[u.role]})`).join(" · ")}
                    </p>
                  )}
                </BarisBidang>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-6 xl:sticky xl:top-6 xl:self-start">
          <Card title="Tambah bidang">
            <TambahBidang />
            <p className="mt-3 text-xs text-muted">Gunakan nama resmi sesuai struktur organisasi, mis. &ldquo;Bidang Aplikasi Informatika&rdquo; atau &ldquo;Sekretariat&rdquo;.</p>
          </Card>
          <Card title="Ketentuan">
            <ul className="list-disc space-y-1.5 pl-4 text-xs text-body">
              <li>Bidang yang sudah dipakai akun atau PRA-RKA tidak dapat dihapus; nonaktifkan bila tidak dipakai lagi.</li>
              <li>Bidang nonaktif tidak dapat dipilih untuk akun baru; PRA-RKA lamanya tetap tersimpan.</li>
              <li>Mengubah nama bidang tidak memindahkan PRA-RKA atau akun di dalamnya.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
