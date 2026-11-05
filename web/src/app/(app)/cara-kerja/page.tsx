import { ArrowRight, ClipboardCheck, Cpu, Database, FileDown, FileSearch, FileUp, ScanLine, UserCheck } from "lucide-react";
import Link from "next/link";
import { Badge, Card, PageHeader, SeverityBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { STATUS_TEMUAN, tanggal, waktu } from "@/lib/format";
import { ISTILAH } from "@/lib/istilah";
import { BATAS, BOBOT, RULES } from "@/lib/rules";

export const metadata = { title: "Cara kerja" };

const ALUR = [
  { icon: FileUp, judul: "Unggah", isi: "Verifikator mengunggah PDF DPPA/RKA hasil SIPD. Berkas disimpan utuh beserta sidik jari SHA-256." },
  { icon: ScanLine, judul: "Pra-cek", isi: "Memastikan PDF punya lapisan teks. Dokumen scan ditandai perlu review manual." },
  { icon: FileSearch, judul: "Ekstraksi", isi: "Header, indikator, rekening, item belanja, dan rencana realisasi dibaca per sel tabel sesuai jenis dokumen (DPA atau RKA); kecocokan total item, rekening, dan sub kegiatan diperiksa." },
  { icon: Database, judul: "Pencocokan master", isi: "Kode sub kegiatan, hierarki, rekening, sumber dana, dan organisasi dicocokkan ke master Kepmendagri pada tanggal acuan." },
  { icon: Cpu, judul: "Rule engine", isi: "21 rule deterministik menghasilkan temuan Error/Warning/Info beserta rujukan halaman regulasi." },
  { icon: UserCheck, judul: "Review", isi: "Verifikator menandai setiap temuan: valid, diabaikan, atau salah deteksi (dengan catatan)." },
  { icon: FileDown, judul: "Laporan", isi: "Skor kepatuhan dihitung ulang dan hasil dapat diekspor ke Excel." },
];

const BAGIAN = [
  { key: "subkegiatan", label: "Sub kegiatan kab/kota", lampiran: "I.C / II.C", dipakai: "VR-01, 02, 03, 08, 10, 21" },
  { key: "hierarki", label: "Urusan · bidang · program · kegiatan", lampiran: "I.C", dipakai: "VR-04" },
  { key: "organisasi", label: "Perangkat daerah", lampiran: "I.G", dipakai: "ORG" },
  { key: "sumber", label: "Sumber pendanaan", lampiran: "I.H / II.H", dipakai: "VR-07" },
  { key: "rekening", label: "Rekening anggaran (akun 4–6)", lampiran: "I.J / I-K", dipakai: "VR-05, 06" },
] as const;

function hitung(rows: { status: string; _count: { _all: number } }[]) {
  const r = { aktif: 0, nonaktif: 0, konflik: 0 } as Record<string, number>;
  for (const x of rows) r[x.status] = (r[x.status] ?? 0) + x._count._all;
  return r;
}

export default async function CaraKerjaPage() {
  await requireUser();
  const [sk, hr, org, sd, rek, regs, imp] = await Promise.all([
    prisma.masterSubkegiatan.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.masterHierarki.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.masterOrganisasi.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.masterSumberPendanaan.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.masterRekening.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.regulation.findMany({ orderBy: { ditetapkan: "asc" } }),
    prisma.masterImport.findFirst({ orderBy: { importedAt: "desc" } }),
  ]);
  const stat = { subkegiatan: hitung(sk), hierarki: hitung(hr), organisasi: hitung(org), sumber: hitung(sd), rekening: hitung(rek) };
  const kelompok = [...new Set(RULES.map((r) => r.kelompok))];
  const nf = new Intl.NumberFormat("id-ID");

  return (
    <>
      <PageHeader
        title="Cara Kerja Verifikasi"
        subtitle="Bagaimana dokumen anggaran diperiksa, dengan dasar apa, dan bagaimana membaca hasilnya."
        action={<Link href="/unggah" className="btn btn-primary">Coba verifikasi <ArrowRight size={16} /></Link>}
      />

      <nav className="mb-6 flex flex-wrap gap-2 text-sm">
        {[
          ["#alur", "1. Alur"], ["#master", "2. Basis pengetahuan"], ["#aturan", "3. Aturan (VR)"],
          ["#hasil", "4. Membaca hasil"], ["#tinjauan", "5. Meninjau temuan"], ["#istilah", "6. Istilah"],
        ].map(([href, label]) => (
          <a key={href} href={href} className="btn btn-outline btn-sm">{label}</a>
        ))}
      </nav>

      <div id="alur" className="scroll-mt-6" />
      <Card title="1. Alur verifikasi" className="mb-6">
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
          {ALUR.map((a, i) => (
            <li key={a.judul} className="relative rounded-lg border border-line p-4">
              <div className="mb-2 flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary-soft text-primary"><a.icon size={18} /></span>
                <span className="text-xs font-semibold text-muted">LANGKAH {i + 1}</span>
              </div>
              <p className="font-semibold text-heading">{a.judul}</p>
              <p className="text-xs">{a.isi}</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-muted">
          Langkah 1–5 berjalan otomatis dalam hitungan detik dan progresnya terlihat langsung di halaman hasil. Langkah 6–7 dilakukan verifikator.
          Hasil selalu sama untuk dokumen, master, dan versi mesin yang sama (deterministik).
        </p>
      </Card>

      <div id="master" className="scroll-mt-6" />
      <Card title="2. Basis pengetahuan: master regulasi" className="mb-6">
        <div className="grid gap-6 xl:grid-cols-2">
          <div>
            <p className="mb-3">
              Master disusun dari Kepmendagri 050-5889/2021 sebagai dasar, lalu ditimpa berurutan oleh empat perubahannya.
              Versi terbaru menang; kode yang dinonaktifkan tidak dihapus agar riwayatnya tetap bisa dirujuk.
            </p>
            <table className="tbl">
              <thead><tr><th>Regulasi</th><th>Ditetapkan</th></tr></thead>
              <tbody>
                {regs.map((r, i) => (
                  <tr key={r.id}>
                    <td>
                      <span className="font-semibold text-heading">Kepmendagri {r.nomor}</span>
                      <p className="text-xs">{i === 0 ? "Master dasar" : `Perubahan ${["I", "II", "III", "IV"][i - 1]}`}</p>
                    </td>
                    <td className="whitespace-nowrap">{tanggal(r.ditetapkan)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <table className="tbl">
              <thead><tr><th>Bagian master</th><th className="text-right">Aktif</th><th className="text-right">Nonaktif</th><th className="text-right">Konflik</th></tr></thead>
              <tbody>
                {BAGIAN.map((b) => (
                  <tr key={b.key}>
                    <td>
                      <span className="font-semibold text-heading">{b.label}</span>
                      <p className="text-xs">Lampiran {b.lampiran} · dipakai {b.dipakai}</p>
                    </td>
                    <td className="text-right">{nf.format(stat[b.key].aktif)}</td>
                    <td className="text-right">{nf.format(stat[b.key].nonaktif)}</td>
                    <td className="text-right">{stat[b.key].konflik ? <Badge tone="warning">{stat[b.key].konflik}</Badge> : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="mt-3 space-y-1.5 text-xs">
              <li><b className="text-heading">Konflik</b>: kode tercantum aktif sekaligus dinonaktifkan dalam regulasi yang sama; dilaporkan sebagai Warning sampai BPKAD memutuskan.</li>
              <li><b className="text-heading">Provisional</b>: seluruh master masih hasil ekstraksi yang menunggu validasi BPKAD; temuan yang bersandar padanya diberi tanda.</li>
              <li><b className="text-heading">Tanggal acuan</b>: status kode dievaluasi pada tanggal yang dipilih saat unggah, sehingga kode yang dinonaktifkan per tanggal itu tertangkap.</li>
            </ul>
            {imp && <p className="mt-3 text-xs text-muted">Master dimuat {waktu(imp.importedAt)}.</p>}
          </div>
        </div>
      </Card>

      <div id="aturan" className="scroll-mt-6" />
      <Card title="3. Aturan yang diperiksa" className="mb-6" bodyClass="overflow-x-auto">
        <div className="mx-5 mt-5 rounded-md bg-primary-soft px-4 py-3 text-sm">
          <b className="text-heading">Apa itu VR?</b> VR adalah singkatan dari <i>Verification Rule</i>, yaitu aturan
          verifikasi. Setiap aturan diberi nomor urut VR-01 sampai VR-21 dan memeriksa satu hal tertentu pada dokumen.
          Contohnya, VR-02 memeriksa apakah kode sub kegiatan sudah dinonaktifkan, dan VR-11 menghitung ulang jumlah
          setiap item belanja. Aturan yang tidak terpenuhi menghasilkan <b className="text-heading">temuan</b>.
          Istilah lain dijelaskan di <a href="#istilah" className="font-semibold text-primary hover:underline">bagian 6</a>.
        </div>
        <table className="tbl">
          <thead><tr><th>Rule</th><th>Severity</th><th>Yang diperiksa</th><th>Cara memeriksa</th><th>Sumber</th></tr></thead>
          <tbody>
            {kelompok.flatMap((k) => [
              <tr key={k}><td colSpan={5} className="bg-page !py-2 text-xs font-semibold uppercase tracking-wide text-heading">{k}</td></tr>,
              ...RULES.filter((r) => r.kelompok === k).map((r) => (
                <tr key={r.id}>
                  <td className="font-semibold whitespace-nowrap text-heading">{r.id}</td>
                  <td>
                    {r.severity === "E/W" ? (
                      <span className="flex gap-1"><SeverityBadge s="E" /><SeverityBadge s="W" /></span>
                    ) : (
                      <SeverityBadge s={r.severity} />
                    )}
                  </td>
                  <td className="min-w-[200px] font-medium text-heading">{r.judul}</td>
                  <td className="min-w-[320px]">
                    {r.cara}
                    {r.contoh && <p className="mt-1 text-xs text-muted">Contoh: {r.contoh}</p>}
                  </td>
                  <td className="text-xs whitespace-nowrap">{r.sumber}</td>
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={<span id="hasil" className="scroll-mt-6">4. Membaca hasil</span>}>
          <ul className="space-y-3">
            <li className="flex items-start gap-3"><SeverityBadge s="E" /><span><b className="text-heading">Error</b> — melanggar kodefikasi atau aritmatika; wajib diperbaiki. Mengurangi skor {BOBOT.E} poin.</span></li>
            <li className="flex items-start gap-3"><SeverityBadge s="W" /><span><b className="text-heading">Warning</b> — perlu justifikasi dari SKPD. Mengurangi skor {BOBOT.W} poin, maksimal {BATAS.W} poin per rule.</span></li>
            <li className="flex items-start gap-3"><SeverityBadge s="I" /><span><b className="text-heading">Info</b> — catatan praktik baik. Mengurangi skor {BOBOT.I} poin, maksimal {BATAS.I} poin per rule.</span></li>
          </ul>
          <p className="mt-4 rounded-md bg-page px-4 py-3 font-mono text-sm text-heading">
            skor = maks(0, 100 − {BOBOT.E}·E − Σ<sub>rule</sub> min({BOBOT.W}·W, {BATAS.W}) − Σ<sub>rule</sub> min({BOBOT.I}·I, {BATAS.I}))
          </p>
          <p className="mt-2 text-xs text-muted">Rumus selama uji coba (PRD D19, D24); potongan Warning dan Info dibatasi per rule agar rule per item tidak menenggelamkan skor.</p>
        </Card>
        <Card title={<span id="tinjauan" className="scroll-mt-6">5. Meninjau temuan</span>}>
          <ul className="space-y-2">
            {(Object.keys(STATUS_TEMUAN) as (keyof typeof STATUS_TEMUAN)[]).map((k) => (
              <li key={k} className="flex gap-3">
                <ClipboardCheck size={16} className="mt-0.5 shrink-0 text-primary" />
                <span>
                  <b className="text-heading">{STATUS_TEMUAN[k]}</b> —{" "}
                  {{
                    OPEN: "status awal setiap temuan.",
                    ACCEPT: "temuan benar dan harus ditindaklanjuti SKPD; tetap mengurangi skor.",
                    OVERRIDE: "temuan benar tetapi dapat diterima (mis. ada dasar hukum); catatan wajib, tidak mengurangi skor.",
                    FALSE_POSITIVE: "sistem salah membaca/menilai; catatan wajib, tidak mengurangi skor, dan menjadi bahan perbaikan mesin.",
                  }[k]}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Setiap temuan menautkan langsung ke halaman PDF yang bersangkutan dan rujukan halaman Kepmendagri.</p>
        </Card>
      </div>

      <div id="istilah" className="scroll-mt-6" />
      <Card title="6. Istilah" className="mt-6">
        <div className="grid gap-x-8 gap-y-6 xl:grid-cols-2">
          {ISTILAH.map((g) => (
            <section key={g.kelompok}>
              <h3 className="mb-2 text-xs font-semibold tracking-wide text-heading uppercase">{g.kelompok}</h3>
              <dl className="divide-y divide-line rounded-md border border-line">
                {g.daftar.map((x) => (
                  <div key={x.istilah} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[180px_1fr] sm:gap-4">
                    <dt className="font-semibold text-heading">{x.istilah}</dt>
                    <dd>{x.arti}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </Card>
    </>
  );
}
