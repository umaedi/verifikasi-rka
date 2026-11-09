import { ArrowLeft, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TombolCetak } from "@/components/pra-rka/TombolCetak";
import { requireUser } from "@/lib/auth";
import { angka, dataCetak, hierarkiDari, rp, waktuPelaksanaan } from "@/lib/cetakPraRka";
import { tanggal } from "@/lib/format";
import { bisaLihat, STATUS_PRA_RKA } from "@/lib/praRka";
import { muatPraRka } from "@/lib/praRkaData";

export const metadata = { title: "Cetak PRA-RKA" };

// Tata letak mengikuti Formulir RKA-Belanja SKPD cetakan SIPD (RKA murni), A4 tegak.
const CSS = `
.lembar { font-family: Arial, Helvetica, sans-serif; font-size: 9pt; color: #000; background: #fff; }
.lembar table { border-collapse: collapse; width: 100%; }
.lembar td, .lembar th { border: 1px solid #000; padding: 2px 4px; vertical-align: top; }
.lembar .tb td { border: none; padding: 1px 4px; }
.lembar .c { text-align: center; } .lembar .r { text-align: right; white-space: nowrap; } .lembar .b { font-weight: bold; }
.lembar thead { display: table-header-group; }
.lembar tr { break-inside: avoid; }
.tanda-air { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 10; }
.tanda-air span { transform: rotate(-35deg); font: 700 64pt Arial, sans-serif; color: rgba(0,0,0,.07); white-space: nowrap; }
@page { size: A4 portrait; margin: 12mm 10mm; }
@media print { .no-print { display: none !important; } body { background: #fff !important; } .lembar { box-shadow: none !important; margin: 0 !important; padding: 0 !important; } }
`;

export default async function CetakPraRka({ params }: PageProps<"/cetak/pra-rka/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const d = await muatPraRka(id);
  if (!d || !bisaLihat(user, { skpdId: d.skpd.id, status: d.status })) notFound();
  const c = await dataCetak(d);
  const disetujui = d.status === "DISETUJUI";
  const kepala = d.penandatangan;
  const sub = hierarkiDari(d, "Sub Kegiatan");
  const keluaran = d.keluaranTarget != null ? `${angka(d.keluaranTarget, 0)} ${d.keluaranSatuan ?? ""}`.trim() : "-";

  const kv = (label: string, nilai: string) => (
    <tr><td style={{ width: "26%" }}>{label}</td><td>: {nilai}</td></tr>
  );

  return (
    <div className="min-h-screen bg-[#eef1f4] py-6 print:bg-white print:py-0">
      <style>{CSS}</style>
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center gap-2 px-4">
        <Link href={`/pra-rka/${d.id}`} className="btn btn-outline"><ArrowLeft size={16} /> Kembali</Link>
        <TombolCetak />
        <a href={`/api/pra-rka/${d.id}/ekspor`} className="btn btn-outline"><FileSpreadsheet size={16} /> Excel</a>
        <span className="text-xs text-muted">Status: {STATUS_PRA_RKA[d.status].label} · versi {d.versi}{!disetujui && " · belum disetujui, dicetak sebagai DRAF"}</span>
      </div>

      <div className="tanda-air"><span>{disetujui ? "PRA-RKA" : "DRAF PRA-RKA"}</span></div>

      <div className="lembar relative mx-auto max-w-[210mm] p-[10mm] shadow">
        <table>
          <tbody>
            <tr>
              <td className="c b" style={{ width: "78%" }}>RENCANA KERJA DAN ANGGARAN<br />SATUAN KERJA PERANGKAT DAERAH</td>
              <td className="c b" rowSpan={2}>Formulir<br />PRA-RKA-Belanja<br />SKPD</td>
            </tr>
            <tr><td className="c b">Pemerintahan Kab. Tulang Bawang Tahun Anggaran {d.tahun}</td></tr>
          </tbody>
        </table>

        <table style={{ marginTop: -1 }}>
          <tbody>
            <tr><td className="c b">Rincian Anggaran Belanja Menurut Program, Kegiatan dan Sub Kegiatan Satuan Kerja Perangkat Daerah</td></tr>
            <tr><td>
              <table className="tb"><tbody>
                {kv("Urusan Pemerintahan", hierarkiDari(d, "Urusan Pemerintahan"))}
                {kv("Bidang Urusan", hierarkiDari(d, "Bidang Urusan"))}
                {kv("Unit Organisasi", `${d.skpd.kode} ${d.skpd.nama}`)}
                {kv("Sub Unit Organisasi", `${d.skpd.kode} ${d.skpd.nama}`)}
                {kv("Program", hierarkiDari(d, "Program"))}
                {kv("Kegiatan", hierarkiDari(d, "Kegiatan"))}
                {kv("Sub Kegiatan", sub)}
                {kv("SPM", "-")}
                {kv("Jenis Layanan", "-")}
                {kv("Sumber Pendanaan", d.sumberDanaUraian ?? "-")}
                {kv("Lokasi", d.lokasi ?? "-")}
                {kv("Waktu Pelaksanaan", waktuPelaksanaan(d))}
                {kv("Kelompok Sasaran", d.kelompokSasaran ?? "-")}
                {kv(`Alokasi ${d.tahun - 1}`, rp(d.alokasiSebelum))}
                {kv(`Alokasi ${d.tahun}`, rp(d.totalAnggaran))}
                {kv(`Alokasi ${d.tahun + 1}`, rp(d.alokasiBerikut))}
              </tbody></table>
            </td></tr>
          </tbody>
        </table>

        <table style={{ marginTop: -1 }}>
          <tbody>
            <tr><td colSpan={3} className="c b">Indikator dan Tolok Ukur Kinerja Kegiatan</td></tr>
            <tr className="c b"><td style={{ width: "20%" }}>Indikator</td><td>Tolok Ukur Kinerja</td><td style={{ width: "20%" }}>Target Kinerja</td></tr>
            <tr><td>Capaian Program</td><td>{d.capaianTolokUkur ?? "-"}</td><td>{d.capaianTarget ?? "-"}</td></tr>
            <tr><td>Masukan</td><td>Dana yang dibutuhkan</td><td>{rp(d.totalAnggaran)}</td></tr>
            <tr><td>Keluaran</td><td>{d.keluaranTolokUkur ?? "-"}</td><td>{keluaran}</td></tr>
            <tr><td>Hasil</td><td>{d.hasilTolokUkur ?? "-"}</td><td>{d.hasilTarget ?? "-"}</td></tr>
          </tbody>
        </table>

        <table style={{ marginTop: -1 }}>
          <tbody>
            <tr><td className="c b">Rincian Anggaran Belanja Kegiatan Satuan Kerja Perangkat Daerah</td></tr>
            <tr><td>
              <table className="tb"><tbody>
                {kv("Sub Kegiatan", sub)}
                {kv("Sumber Pendanaan", d.sumberDanaUraian ?? "-")}
                {kv("Lokasi", d.lokasi ?? "-")}
                {kv("Keluaran Sub Kegiatan", d.keluaranTolokUkur ? `${d.keluaranTolokUkur} ${keluaran}` : "-")}
                {kv("Waktu Pelaksanaan", waktuPelaksanaan(d))}
                {kv("Keterangan", d.keterangan ?? "")}
              </tbody></table>
            </td></tr>
          </tbody>
        </table>

        <table style={{ marginTop: -1 }}>
          <thead>
            <tr className="c b">
              <td rowSpan={2} style={{ width: "15%" }}>Kode Rekening</td>
              <td rowSpan={2}>Uraian</td>
              <td colSpan={4}>Rinci Perhitungan</td>
              <td rowSpan={2} style={{ width: "14%" }}>Jumlah</td>
            </tr>
            <tr className="c b">
              <td style={{ width: "12%" }}>Koefisien</td><td style={{ width: "9%" }}>Satuan</td><td style={{ width: "12%" }}>Harga</td><td style={{ width: "5%" }}>PPN</td>
            </tr>
          </thead>
          <tbody>
            {c.baris.map((b, i) => {
              if (b.tipe === "rekening") {
                return <tr key={i} className="b"><td>{b.kode}</td><td colSpan={5}>{b.uraian}</td><td className="r">{angka(b.jumlah)}</td></tr>;
              }
              if (b.tipe === "kelompok" || b.tipe === "sub") {
                return <tr key={i}><td /><td colSpan={5} className={b.tipe === "kelompok" ? "b" : ""}>{b.teks}</td><td className="r">{angka(b.jumlah)}</td></tr>;
              }
              return (
                <tr key={i}>
                  <td />
                  <td>{b.uraian}{b.spesifikasi && <><br />Spesifikasi : {b.spesifikasi}</>}</td>
                  <td>{b.koefisien}</td><td>{b.satuan}</td><td className="r">{angka(b.harga)}</td><td className="c">{angka(b.ppn, 0)} %</td>
                  <td className="r">{angka(b.jumlah)}</td>
                </tr>
              );
            })}
            <tr className="b"><td colSpan={6} className="r">Jumlah :</td><td className="r">{angka(d.totalAnggaran)}</td></tr>
          </tbody>
        </table>

        <table style={{ marginTop: -1 }}>
          <tbody>
            <tr>
              <td style={{ width: "55%", borderRight: "none" }} />
              <td className="c" style={{ borderLeft: "none" }}>
                Kab. Tulang Bawang, {c.skpdTtd ? tanggal(c.skpdTtd.createdAt) : "...................."}<br />
                {c.skpdTtd?.jabatan ?? kepala?.jabatan ?? `Kepala ${d.skpd.nama}`}
                <div style={{ height: 64, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- gambar privat lewat API ber-otorisasi */}
                  {c.skpdTtd && <img src={`/api/pra-rka/${d.id}/tanda-tangan/${c.skpdTtd.id}`} alt="Tanda tangan Kepala SKPD" style={{ maxHeight: 64 }} />}
                </div>
                <span className="b" style={{ textDecoration: "underline" }}>{c.skpdTtd?.nama ?? kepala?.namaLengkap ?? "...................."}</span><br />
                NIP. {c.skpdTtd?.nip ?? kepala?.nip ?? ""}
              </td>
            </tr>
          </tbody>
        </table>

        <table style={{ marginTop: -1 }}>
          <tbody>
            <tr><td colSpan={5}>
              <table className="tb"><tbody>
                {kv("Pembahasan", "Pemeriksaan PRA-RKA oleh BAPPERIDA dan BPKAD")}
                {kv("Tanggal", disetujui && c.tanggalSetuju ? tanggal(c.tanggalSetuju) : "-")}
                {kv("Catatan", c.catatanPersetujuan.length ? "" : "-")}
              </tbody></table>
              {c.catatanPersetujuan.length > 0 && (
                <ol style={{ margin: "0 0 0 2.2em", listStyle: "decimal" }}>{c.catatanPersetujuan.map((t, i) => <li key={i}>{t}</li>)}</ol>
              )}
            </td></tr>
            <tr><td colSpan={5} className="c b">Pemeriksa PRA-RKA</td></tr>
            <tr className="c b"><td style={{ width: "5%" }}>No</td><td>Nama</td><td style={{ width: "22%" }}>NIP</td><td style={{ width: "18%" }}>Jabatan</td><td style={{ width: "20%" }}>Tanda Tangan</td></tr>
            {c.pemeriksa.map((p, i) => (
              <tr key={p.tahap}>
                <td className="c">{i + 1}</td>
                <td>{p.ttd?.nama ?? "-"}</td>
                <td>{p.ttd?.nip ?? "-"}</td>
                <td>{p.ttd?.jabatan ?? "-"} ({p.tahap})</td>
                <td className="c" style={{ height: 44 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- gambar privat lewat API ber-otorisasi */}
                  {p.ttd && <img src={`/api/pra-rka/${d.id}/tanda-tangan/${p.ttd.id}`} alt={`Tanda tangan ${p.tahap}`} style={{ maxHeight: 40, margin: "0 auto" }} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <p style={{ marginTop: 6, fontSize: "7pt", color: "#444" }}>
          Dicetak dari aplikasi Verifikasi RKA (PRA-RKA, bukan cetakan SIPD) · versi pengajuan {d.versi}
          {c.snapshotSha256 && <> · SHA-256 isian #{c.snapshotSha256.slice(0, 16)}</>}
          {!disetujui && " · DRAF: belum disetujui BPKAD"}
        </p>
      </div>
    </div>
  );
}
