import { Search } from "lucide-react";
import Link from "next/link";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { tanggal } from "@/lib/format";

export const metadata = { title: "Master data" };

const BAGIAN = {
  subkegiatan: "Sub kegiatan (C)",
  hierarki: "Urusan s.d. kegiatan (C)",
  rekening: "Rekening (J)",
  sumber: "Sumber pendanaan (H)",
  organisasi: "Perangkat daerah (G)",
} as const;
type Bagian = keyof typeof BAGIAN;

type Row = {
  kode: string; uraian: string; level: string; status: string; berlaku_mulai: string; berlaku_sampai: string;
  sumber_dokumen: string; sumber_halaman: string; halaman_penonaktifan?: string; versi_regulasi?: string;
  bukti_status?: string; kode_pengganti?: string; indikator?: string; satuan?: string; kinerja?: string;
  status_validasi: string; catatan: string;
};

const STATUS_TONE = { aktif: "success", nonaktif: "danger", konflik: "warning" } as const;

async function cari(bagian: Bagian, q: string): Promise<Row[]> {
  const where = q ? { OR: [{ kode: { startsWith: q } }, { uraian: { contains: q, mode: "insensitive" as const } }] } : {};
  const opt = { where, take: 50, orderBy: { kode: "asc" as const } };
  switch (bagian) {
    case "subkegiatan": return prisma.masterSubkegiatan.findMany(opt);
    case "hierarki": return prisma.masterHierarki.findMany(opt);
    case "rekening": return prisma.masterRekening.findMany(opt);
    case "sumber": return prisma.masterSumberPendanaan.findMany(opt);
    case "organisasi": return prisma.masterOrganisasi.findMany(opt);
  }
}

async function riwayat(bagian: Bagian, kode: string) {
  if (bagian === "subkegiatan" || bagian === "hierarki") {
    return prisma.subkegiatanHistory.findMany({ where: { kode }, orderBy: { versi: "asc" } });
  }
  const b = { rekening: "J", sumber: "H", organisasi: "G" }[bagian];
  return prisma.lampiranHistory.findMany({ where: { bagian: b, kode }, orderBy: { versi: "asc" } });
}

async function penonaktifan(bagian: Bagian, kode: string) {
  if (bagian === "subkegiatan") return prisma.penonaktifan.findMany({ where: { kode }, orderBy: { versi: "asc" } });
  if (bagian === "rekening" || bagian === "sumber") {
    return prisma.penonaktifanLampiran.findMany({ where: { kode, section: bagian === "rekening" ? "J" : "H" }, orderBy: { versi: "asc" } });
  }
  return [];
}

export default async function MasterPage({ searchParams }: PageProps<"/master">) {
  await requireUser();
  const sp = await searchParams;
  const bagian = (typeof sp.bagian === "string" && sp.bagian in BAGIAN ? sp.bagian : "subkegiatan") as Bagian;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const kode = typeof sp.kode === "string" ? sp.kode : null;

  const [rows, regs] = await Promise.all([cari(bagian, q), prisma.regulation.findMany()]);
  const nomor = Object.fromEntries(regs.map((r) => [r.id, `Kepmendagri ${r.nomor}`]));
  const pilih = kode ? (await cari(bagian, kode)).find((r) => r.kode === kode) ?? null : null;
  const [hist, pen] = pilih ? await Promise.all([riwayat(bagian, pilih.kode), penonaktifan(bagian, pilih.kode)]) : [[], []];
  const link = (k: string) => `/master?${new URLSearchParams({ bagian, q, kode: k })}`;

  return (
    <>
      <PageHeader title="Master Data" subtitle="Kodefikasi & nomenklatur hasil konsolidasi Kepmendagri 050-5889/2021 + Perubahan I–IV yang dipakai mesin verifikasi." />

      <Card className="mb-6">
        <form className="flex flex-wrap gap-3" method="get">
          <select name="bagian" defaultValue={bagian} className="input !w-auto">
            {Object.entries(BAGIAN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input name="q" defaultValue={q} placeholder="Awal kode (mis. 2.16.03) atau kata pada uraian" className="input min-w-[260px] flex-1" />
          <button className="btn btn-primary"><Search size={16} /> Cari</button>
        </form>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
        <Card title={`Hasil${rows.length === 50 ? " (50 pertama)" : ` (${rows.length})`}`} bodyClass="overflow-x-auto">
          {rows.length === 0 ? (
            <Empty>Tidak ada kode yang cocok.</Empty>
          ) : (
            <table className="tbl">
              <thead><tr><th>Kode</th><th>Uraian</th><th>Status</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.kode}-${i}`} className={pilih?.kode === r.kode ? "!bg-primary-soft" : ""}>
                    <td className="font-mono whitespace-nowrap"><Link href={link(r.kode)} className="text-primary hover:underline">{r.kode}</Link></td>
                    <td>{r.uraian}<p className="text-xs text-muted">{r.level}</p></td>
                    <td><Badge tone={STATUS_TONE[r.status as keyof typeof STATUS_TONE] ?? "secondary"}>{r.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Detail kode" className="self-start xl:sticky xl:top-24">
          {!pilih ? (
            <Empty>Pilih kode untuk melihat status, masa berlaku, dan riwayatnya.</Empty>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="font-mono text-heading">{pilih.kode}</p>
                <p className="text-base font-semibold text-heading">{pilih.uraian}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Badge tone={STATUS_TONE[pilih.status as keyof typeof STATUS_TONE] ?? "secondary"}>{pilih.status}</Badge>
                  <Badge tone="warning">{pilih.status_validasi}</Badge>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-xs text-muted">Berlaku mulai</dt><dd>{tanggal(pilih.berlaku_mulai || null)}</dd></div>
                <div><dt className="text-xs text-muted">Berlaku sampai</dt><dd>{pilih.berlaku_sampai ? tanggal(pilih.berlaku_sampai) : "masih berlaku"}</dd></div>
                <div className="col-span-2"><dt className="text-xs text-muted">Sumber</dt><dd>{nomor[pilih.sumber_dokumen] ?? pilih.sumber_dokumen}, hal. {pilih.sumber_halaman}</dd></div>
                {pilih.halaman_penonaktifan && (
                  <div className="col-span-2"><dt className="text-xs text-muted">Dinonaktifkan oleh</dt><dd>{nomor[pilih.versi_regulasi ?? ""] ?? pilih.versi_regulasi}, hal. {pilih.halaman_penonaktifan}</dd></div>
                )}
                {pilih.kode_pengganti && <div className="col-span-2"><dt className="text-xs text-muted">Kode pengganti</dt><dd className="font-mono">{pilih.kode_pengganti}</dd></div>}
                {pilih.indikator && <div className="col-span-2"><dt className="text-xs text-muted">Indikator · satuan</dt><dd>{pilih.indikator} · {pilih.satuan}</dd></div>}
                {pilih.catatan && <div className="col-span-2"><dt className="text-xs text-muted">Catatan</dt><dd>{pilih.catatan}</dd></div>}
              </dl>
              {hist.length > 0 && (
                <div>
                  <p className="label">Riwayat di setiap versi</p>
                  <ul className="space-y-1.5 text-xs">
                    {hist.map((h) => (
                      <li key={h.id} className="rounded bg-page px-3 py-1.5">
                        <b className="text-heading">{h.short}</b> · hal. {h.halaman} — {h.uraian}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {pen.length > 0 && (
                <div>
                  <p className="label">Tercantum di daftar penonaktifan</p>
                  <ul className="space-y-1.5 text-xs">
                    {pen.map((p) => (
                      <li key={p.id} className="rounded bg-danger-soft/60 px-3 py-1.5">
                        <b className="text-heading">{nomor[p.versi] ?? p.versi}</b> · hal. {p.halaman}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
