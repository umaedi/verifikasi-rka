import { FormPaguSkpd } from "@/components/pagu/FormPagu";
import { Card, PageHeader, StatCard } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rupiah, waktu } from "@/lib/format";
import { TAHUN_PRA_RKA } from "@/lib/praRka";

export const metadata = { title: "Pagu SKPD" };

// BAPPERIDA menetapkan pagu per SKPD sebelum SKPD menyusun PRA-RKA (D45).
export default async function PaguSkpdPage({ searchParams }: PageProps<"/pagu">) {
  await requireUser(["verifikator_bapperida", "admin"]);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const belum = sp.belum === "1";
  const [skpd, pagu, pakai] = await Promise.all([
    prisma.skpd.findMany({
      where: { status: "aktif", ...(q ? { OR: [{ nama: { contains: q, mode: "insensitive" } }, { kode: { startsWith: q } }] } : {}) },
      orderBy: [{ urutan: "asc" }, { nama: "asc" }], select: { id: true, nama: true, kode: true },
    }),
    prisma.paguSkpd.findMany({ where: { tahun: TAHUN_PRA_RKA }, include: { diubahOleh: { select: { nama: true } } } }),
    prisma.praRka.findMany({ where: { tahun: TAHUN_PRA_RKA }, select: { skpdId: true, totalAnggaran: true, sampaiPemeriksaAt: true } }),
  ]);
  const paguPer = new Map(pagu.map((p) => [p.skpdId, p]));
  // diteruskan = sudah sampai pemeriksa (mengikat pagu); proses = masih di lingkungan SKPD
  const pakaiPer = new Map<number, { diteruskan: number; proses: number }>();
  for (const p of pakai) {
    const x = pakaiPer.get(p.skpdId) ?? { diteruskan: 0, proses: 0 };
    x[p.sampaiPemeriksaAt ? "diteruskan" : "proses"] += Number(p.totalAnggaran);
    pakaiPer.set(p.skpdId, x);
  }
  const baris = skpd.filter((s) => !belum || !paguPer.has(s.id));
  const totalPagu = pagu.reduce((s, p) => s + Number(p.nilai), 0);
  const totalDiteruskan = [...pakaiPer.values()].reduce((s, v) => s + v.diteruskan, 0);
  const jumlahAktif = await prisma.skpd.count({ where: { status: "aktif" } });

  return (
    <>
      <PageHeader title={`Pagu SKPD ${TAHUN_PRA_RKA}`}
        subtitle="Pagu ditetapkan BAPPERIDA sebelum SKPD menyusun PRA-RKA. Bidang menyusun bebas; Kepala SKPD menjaga agar total PRA-RKA yang diteruskan tidak melebihi pagu (boleh kurang)." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="SKPD dengan pagu" value={`${pagu.length} / ${jumlahAktif}`} />
        <StatCard label="Total pagu ditetapkan" value={rupiah(totalPagu)} />
        <StatCard label="Total PRA-RKA diteruskan SKPD" value={rupiah(totalDiteruskan)} />
      </div>
      <form className="mb-4 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={q} placeholder="Cari nama atau kode SKPD…" className="input !w-72" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="belum" value="1" defaultChecked={belum} className="h-4 w-4" /> Hanya yang belum ditetapkan</label>
        <button className="btn btn-outline">Terapkan</button>
      </form>
      <Card bodyClass="overflow-x-auto">
        <table className="tbl text-sm">
          <thead><tr><th>SKPD</th><th className="w-80">Pagu {TAHUN_PRA_RKA}</th><th className="text-right">Diteruskan SKPD</th><th className="text-right">Dalam proses SKPD</th><th className="text-right">Sisa</th></tr></thead>
          <tbody>
            {baris.map((s) => {
              const p = paguPer.get(s.id);
              const nilai = p ? Number(p.nilai) : null;
              const { diteruskan, proses } = pakaiPer.get(s.id) ?? { diteruskan: 0, proses: 0 };
              return (
                <tr key={s.id}>
                  <td className="min-w-[240px]">
                    <span className="font-semibold text-heading">{s.nama}</span>
                    <p className="font-mono text-xs text-muted">{s.kode}</p>
                    {p && <p className="text-xs text-muted">Diubah {waktu(p.updatedAt)}{p.diubahOleh ? ` oleh ${p.diubahOleh.nama}` : ""}</p>}
                  </td>
                  <td><FormPaguSkpd skpdId={s.id} nama={s.nama} pagu={nilai} catatan={p?.catatan ?? null} /></td>
                  <td className={`text-right whitespace-nowrap ${nilai != null && diteruskan > nilai ? "font-semibold text-danger-ink" : ""}`}>{rupiah(diteruskan)}</td>
                  <td className="text-right whitespace-nowrap text-muted">{rupiah(proses)}</td>
                  <td className="text-right font-semibold whitespace-nowrap text-heading">{nilai == null ? <span className="text-xs font-normal text-warning-ink">belum ditetapkan</span> : rupiah(nilai - diteruskan)}</td>
                </tr>
              );
            })}
            {baris.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-muted">Tidak ada SKPD yang cocok.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}
