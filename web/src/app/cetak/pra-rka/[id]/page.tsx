import { ArrowLeft, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TombolCetak } from "@/components/pra-rka/TombolCetak";
import { Watermark } from "@/components/Watermark";
import { audit, requireUser } from "@/lib/auth";
import { angka, dataCetak, hierarkiDari, rp, waktuPelaksanaan } from "@/lib/cetakPraRka";
import { tanggal, waktu } from "@/lib/format";
import { bisaLihat, STATUS_PRA_RKA } from "@/lib/praRka";
import { muatPraRka } from "@/lib/praRkaData";
import { NAMA_APLIKASI } from "@/lib/aplikasi";
import { identitasJejak, tandaAirAktif, waktuJejak } from "@/lib/watermark";

export const metadata = { title: "Cetak PRA-RKA" };

// Tata letak mengikuti cetakan "Cetak RKA Rincian Belanja" SIPD (RKA murni: satu
// set Rincian Perhitungan, indikator tanpa Sebelum/Sesudah), A4 tegak. Susunan
// kolom & label dijaga sama agar cetakan ini juga terbaca ekstraktor profil RKA.
const CSS = `
.lembar { font-family: Arial, Helvetica, sans-serif; font-size: 8pt; color: #000; background: #fff; }
.lembar table { border-collapse: collapse; width: 100%; margin-bottom: 4mm; }
.lembar td { border: 1px solid #000; padding: 2px 4px; vertical-align: middle; }
.lembar .c { text-align: center; } .lembar .r { text-align: right; white-space: nowrap; } .lembar .b { font-weight: bold; }
.lembar .judul td { font-size: 10pt; }
.lembar .kv td:first-child { width: 17%; }
.lembar thead { display: table-header-group; }
.lembar tr { break-inside: avoid; }
.lembar .ind { padding-left: 14px; }
.tanda-air { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 10; }
.tanda-air span { transform: rotate(-35deg); font: 700 64pt Arial, sans-serif; color: rgba(0,0,0,.07); white-space: nowrap; }
@page { size: A4 portrait; margin: 10mm 8mm; }
@media print { .no-print { display: none !important; } body { background: #fff !important; } .lembar { box-shadow: none !important; margin: 0 !important; padding: 0 !important; } }
`;

export default async function CetakPraRka({ params }: PageProps<"/cetak/pra-rka/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const d = await muatPraRka(id);
  if (!d || !bisaLihat(user, d.ref)) notFound();
  const c = await dataCetak(d);
  // jejak pembukaan cetakan: dipadankan dengan nama & waktu pada tanda air bila cetakan bocor
  await audit(user.id, "lihat_cetak", "pra_rka", d.id, { versi: d.versi, status: d.status });
  const disetujui = d.status === "DISETUJUI";
  const kepala = d.penandatangan;
  const sub = hierarkiDari(d, "Sub Kegiatan");
  const keluaran = d.keluaranTarget != null ? `${angka(d.keluaranTarget, 0)} ${d.keluaranSatuan ?? ""}`.trim() : "-";
  const imgTtd = (ttdId: string) => `/api/pra-rka/${d.id}/tanda-tangan/${ttdId}`;

  const kv = (label: string, nilai: string) => (
    <tr><td>{label}</td><td>: {nilai}</td></tr>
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

      {tandaAirAktif() && <Watermark identitas={identitasJejak(user)} waktuAwal={waktuJejak()} />}
      <div className="tanda-air"><span>{disetujui ? "PRA-RKA" : "DRAF PRA-RKA"}</span></div>

      <div className="lembar relative mx-auto max-w-[210mm] p-[8mm] shadow">
        <table className="judul" style={{ marginBottom: 0 }}>
          <tbody>
            <tr>
              <td className="c b" style={{ fontSize: "12pt", height: 52 }}>RENCANA KERJA DAN ANGGARAN<br />SATUAN KERJA PERANGKAT DAERAH</td>
              <td className="c b" style={{ width: "17%" }}>Formulir<br />PRA-RKA-BELANJA<br />SKPD</td>
            </tr>
          </tbody>
        </table>
        <table className="judul"><tbody><tr><td className="c">Pemerintahan Kab. Tulang Bawang Tahun Anggaran {d.tahun}</td></tr></tbody></table>

        <table className="kv">
          <tbody>
            <tr className="judul"><td colSpan={2} className="c" style={{ fontSize: "11pt" }}>Rincian Anggaran Belanja Menurut Program, Kegiatan dan Sub Kegiatan</td></tr>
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
          </tbody>
        </table>

        <table>
          <tbody>
            <tr className="judul"><td colSpan={3} className="c">Indikator dan Tolok Ukur Kinerja Kegiatan</td></tr>
            <tr className="c" style={{ fontSize: "9pt" }}><td style={{ width: "17%" }}>Indikator</td><td>Tolok Ukur Kinerja</td><td style={{ width: "22%" }}>Target Kinerja</td></tr>
            <tr><td>Capaian Program</td><td>{d.capaianTolokUkur ?? "-"}</td><td>{d.capaianTarget ?? "-"}</td></tr>
            <tr><td>Masukan</td><td>Dana yang dibutuhkan</td><td>{rp(d.totalAnggaran)}</td></tr>
            <tr><td>Keluaran</td><td>: {d.keluaranTolokUkur ?? "-"}</td><td>{keluaran}</td></tr>
            <tr><td>Hasil</td><td>: {d.hasilTolokUkur ?? "-"}</td><td>{d.hasilTarget ?? "-"}</td></tr>
          </tbody>
        </table>

        <table className="kv">
          <tbody>
            <tr className="judul"><td colSpan={2} className="c">Rincian Anggaran Belanja Kegiatan<br />Satuan Kerja Perangkat Daerah</td></tr>
            {kv("Sub Kegiatan", sub)}
            {kv("Sumber Pendanaan", d.sumberDanaUraian ?? "-")}
            {kv("Lokasi", d.lokasi ?? "-")}
            {kv("Keluaran Sub Kegiatan", d.keluaranTolokUkur ?? "-")}
            {kv("Waktu Pelaksanaan", waktuPelaksanaan(d))}
            {kv("Keterangan", d.keterangan ?? "")}
          </tbody>
        </table>

        <table>
          <thead>
            <tr className="judul"><td colSpan={7} className="c b">Rincian Anggaran Belanja Sub Kegiatan<br />Satuan Kerja Perangkat Daerah</td></tr>
            <tr className="c b" style={{ fontSize: "7pt" }}>
              <td rowSpan={2} style={{ width: "13%" }}>Kode Rekening</td>
              <td rowSpan={2}>Uraian</td>
              <td colSpan={4}>Rincian Perhitungan</td>
              <td rowSpan={2} style={{ width: "13%" }}>Jumlah (Rp)</td>
            </tr>
            <tr className="c b" style={{ fontSize: "7pt" }}>
              <td style={{ width: "10%" }}>Koefisien</td><td style={{ width: "8%" }}>Satuan</td><td style={{ width: "12%" }}>Harga (Rp)</td><td style={{ width: "5%" }}>PPN</td>
            </tr>
          </thead>
          <tbody>
            {c.baris.map((b, i) => {
              if (b.tipe === "rekening") {
                return <tr key={i} className="b"><td>{b.kode}</td><td colSpan={5}>{b.uraian}</td><td className="r">{angka(b.jumlah)}</td></tr>;
              }
              if (b.tipe === "kelompok") {
                return (
                  <tr key={i} className="b"><td /><td colSpan={5}>{b.teks}{b.sumberDana && <><br /><span className="ind">Sumber Dana : {b.sumberDana}</span></>}</td>
                    <td className="r">{angka(b.jumlah)}</td></tr>
                );
              }
              if (b.tipe === "sub") {
                return <tr key={i} className="b"><td /><td colSpan={5}>{b.teks}</td><td className="r">{angka(b.jumlah)}</td></tr>;
              }
              return (
                <tr key={i}>
                  <td />
                  <td>{b.uraian}{b.spesifikasi && <><br />Spesifikasi : {b.spesifikasi}</>}</td>
                  <td>{b.koefisien}</td><td>{b.satuan}</td><td className="r">{angka(b.harga)}</td>
                  <td>{b.ppn ? `${angka(b.ppn, 0)} %` : "-"}</td>
                  <td className="r">{angka(b.jumlah)}</td>
                </tr>
              );
            })}
            <tr className="b" style={{ fontSize: "9pt" }}><td colSpan={6} className="r">Jumlah Anggaran Sub Kegiatan :</td><td className="r">{angka(d.totalAnggaran)}</td></tr>
            <tr>
              <td colSpan={3} style={{ height: 150 }} />
              <td colSpan={4} className="c" style={{ fontSize: "9pt", verticalAlign: "top" }}>
                Kab. Tulang Bawang, {c.skpdTtd ? tanggal(c.skpdTtd.createdAt) : ".............................."}<br />
                {c.skpdTtd?.jabatan ?? c.kepalaAkun?.jabatan ?? kepala?.jabatan ?? `Kepala ${d.skpd.nama}`}
                <div style={{ height: 100, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- gambar privat lewat API ber-otorisasi; QR verifikasi (D56) ≈ 25 mm */}
                  {c.skpdTtd && <img src={imgTtd(c.skpdTtd.id)} alt="Tanda tangan Kepala SKPD" style={{ maxHeight: 96 }} />}
                </div>
                {c.skpdTtd && <div style={{ fontSize: "6.5pt", marginBottom: 2 }}>Ditandatangani elektronik {waktu(c.skpdTtd.createdAt)} WIB</div>}
                {c.skpdTtd?.nama ?? c.kepalaAkun?.nama ?? kepala?.namaLengkap ?? ".............................."}<br />
                NIP. {c.skpdTtd?.nip ?? c.kepalaAkun?.nip ?? kepala?.nip ?? ""}
              </td>
            </tr>
          </tbody>
        </table>

        <table>
          <tbody>
            <tr><td style={{ width: "13%" }}>Pembahasan</td><td style={{ width: 16 }} className="c">:</td><td>Persetujuan Kepala Bidang &amp; Kepala SKPD, pemeriksaan PRA-RKA oleh BAPPERIDA dan BPKAD</td></tr>
            <tr><td>Tanggal</td><td className="c">:</td><td>{disetujui && c.tanggalSetuju ? tanggal(c.tanggalSetuju) : ""}</td></tr>
            <tr><td>Catatan</td><td className="c">:</td><td /></tr>
            {(c.catatanPersetujuan.length ? c.catatanPersetujuan : ["", ""]).map((t, i) => (
              <tr key={i}><td colSpan={3}>{i + 1}. {t}</td></tr>
            ))}
          </tbody>
        </table>

        <table>
          <tbody>
            <tr><td colSpan={5} className="c" style={{ fontSize: "9pt" }}>Pemeriksa PRA-RKA</td></tr>
            <tr className="c" style={{ fontSize: "9pt" }}><td style={{ width: "4%" }}>No</td><td>Nama</td><td style={{ width: "19%" }}>NIP</td><td style={{ width: "18%" }}>Jabatan</td><td style={{ width: "18%" }}>Tanda Tangan</td></tr>
            {c.pemeriksa.map((p, i) => (
              <tr key={p.tahap}>
                <td className="c">{i + 1}</td>
                <td>{p.ttd?.nama ?? ""}</td>
                <td>{p.ttd?.nip ?? ""}</td>
                <td>{p.ttd?.jabatan ? `${p.ttd.jabatan} (${p.label})` : p.label}</td>
                <td className="c" style={{ height: 70, padding: 1 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- gambar privat lewat API ber-otorisasi; QR verifikasi (D56) */}
                  {p.ttd && <img src={imgTtd(p.ttd.id)} alt={`Tanda tangan ${p.label}`} style={{ maxHeight: 62, margin: "0 auto" }} />}
                  {p.ttd && <div style={{ fontSize: "6pt" }}>{waktu(p.ttd.createdAt)} WIB</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <p style={{ fontSize: "6pt", color: "#555" }}>
          {NAMA_APLIKASI}: dicetak pada {waktu(new Date())} | PRA-RKA TA {d.tahun} versi {d.versi} | {disetujui ? "Disetujui BPKAD" : "DRAF"}
          {c.snapshotSha256 && <> | SHA-256 isian {c.snapshotSha256.slice(0, 16)}</>} | bukan cetakan SIPD
        </p>
      </div>
    </div>
  );
}
