import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api";
import { audit } from "@/lib/auth";
import { dataCetak, hierarkiDari, waktuPelaksanaan } from "@/lib/cetakPraRka";
import { bisaLihat } from "@/lib/praRka";
import { muatPraRka } from "@/lib/praRkaData";
import { NAMA_APLIKASI } from "@/lib/aplikasi";
import { tandaiPengunduh } from "@/lib/jejakExcel";

// Kolom mengikuti cetakan RKA-Belanja SKPD: A Kode Rekening | B Uraian |
// C Koefisien | D Satuan | E Harga | F PPN | G Jumlah. Item memakai rumus
// =volume*harga*(1+PPN) agar dapat dihitung ulang di Excel seperti contoh BPKAD.
const TIPIS = { style: "thin", color: { argb: "FF000000" } } as const;
const KOTAK = { top: TIPIS, left: TIPIS, bottom: TIPIS, right: TIPIS };
const RUPIAH = "#,##0.00";

export async function GET(_req: Request, ctx: RouteContext<"/api/pra-rka/[id]/ekspor">) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const d = await muatPraRka(id);
  if (!d || !bisaLihat(auth.user, d.ref)) {
    return NextResponse.json({ message: "PRA-RKA tidak ditemukan." }, { status: 404 });
  }
  const c = await dataCetak(d);

  const wb = new ExcelJS.Workbook();
  wb.creator = NAMA_APLIKASI;
  const ws = wb.addWorksheet("PRA-RKA", { pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  ws.columns = [{ width: 20 }, { width: 52 }, { width: 18 }, { width: 14 }, { width: 16 }, { width: 7 }, { width: 18 }];
  const tulis = (vals: (string | number | null)[], opsi: { bold?: boolean; merge?: [number, number]; center?: boolean } = {}) => {
    const r = ws.addRow(vals);
    if (opsi.merge) ws.mergeCells(r.number, opsi.merge[0], r.number, opsi.merge[1]);
    r.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: "Arial", size: 9, bold: opsi.bold };
      cell.alignment = { vertical: "top", wrapText: true, horizontal: opsi.center ? "center" : undefined };
    });
    return r;
  };
  const kv = (label: string, nilai: string) => tulis([label, `: ${nilai}`], { merge: [2, 7] });

  tulis(["RENCANA KERJA DAN ANGGARAN SATUAN KERJA PERANGKAT DAERAH"], { bold: true, merge: [1, 7], center: true });
  tulis([`Pemerintahan Kab. Tulang Bawang Tahun Anggaran ${d.tahun}`], { bold: true, merge: [1, 7], center: true });
  tulis([d.status === "DISETUJUI" ? "Formulir PRA-RKA-Belanja SKPD" : "Formulir PRA-RKA-Belanja SKPD (DRAF, belum disetujui)"], { merge: [1, 7], center: true });
  ws.addRow([]);
  kv("Urusan Pemerintahan", hierarkiDari(d, "Urusan Pemerintahan"));
  kv("Bidang Urusan", hierarkiDari(d, "Bidang Urusan"));
  kv("Unit Organisasi", `${d.skpd.kode} ${d.skpd.nama}`);
  kv("Sub Unit Organisasi", `${d.skpd.kode} ${d.skpd.nama}`);
  kv("Program", hierarkiDari(d, "Program"));
  kv("Kegiatan", hierarkiDari(d, "Kegiatan"));
  kv("Sub Kegiatan", hierarkiDari(d, "Sub Kegiatan"));
  kv("Sumber Pendanaan", d.sumberDanaUraian ?? "-");
  kv("Lokasi", d.lokasi ?? "-");
  kv("Waktu Pelaksanaan", waktuPelaksanaan(d));
  kv("Kelompok Sasaran", d.kelompokSasaran ?? "-");
  for (const [th, v] of [[d.tahun - 1, d.alokasiSebelum], [d.tahun, d.totalAnggaran], [d.tahun + 1, d.alokasiBerikut]] as const) {
    const r = tulis([`Alokasi ${th}`, null, null, null, null, null, v ?? 0]);
    r.getCell(7).numFmt = RUPIAH;
  }
  ws.addRow([]);
  tulis(["Indikator", "Tolok Ukur Kinerja", null, null, null, null, "Target Kinerja"], { bold: true });
  const keluaran = d.keluaranTarget != null ? `${d.keluaranTarget} ${d.keluaranSatuan ?? ""}`.trim() : "-";
  for (const [a, b, t] of [
    ["Capaian Program", d.capaianTolokUkur, d.capaianTarget],
    ["Masukan", "Dana yang dibutuhkan", null],
    ["Keluaran", d.keluaranTolokUkur, keluaran],
    ["Hasil", d.hasilTolokUkur, d.hasilTarget],
  ] as const) {
    const r = tulis([a, b ?? "-", null, null, null, null, t ?? "-"]);
    ws.mergeCells(r.number, 2, r.number, 6);
  }
  const barisMasukan = ws.lastRow!.number - 2; // rumus diisi setelah baris Jumlah diketahui
  ws.addRow([]);

  const h1 = tulis(["Kode Rekening", "Uraian", "Rinci Perhitungan", null, null, null, "Jumlah"], { bold: true, center: true });
  ws.mergeCells(h1.number, 3, h1.number, 6);
  const h2 = tulis([null, null, "Koefisien", "Satuan", "Harga", "PPN", null], { bold: true, center: true });
  ws.mergeCells(h1.number, 1, h2.number, 1);
  ws.mergeCells(h1.number, 2, h2.number, 2);
  ws.mergeCells(h1.number, 7, h2.number, 7);
  const awal = h1.number;

  for (const b of c.baris) {
    if (b.tipe === "item") {
      const r = tulis([null, b.spesifikasi ? `${b.uraian}\nSpesifikasi : ${b.spesifikasi}` : b.uraian, b.koefisien, b.satuan, b.harga, b.ppn / 100, null]);
      r.getCell(7).value = { formula: `ROUND(${b.volume}*E${r.number}*(1+F${r.number}),0)`, result: b.jumlah };
      r.getCell(5).numFmt = RUPIAH;
      r.getCell(6).numFmt = "0%";
      r.getCell(7).numFmt = RUPIAH;
    } else {
      const r = b.tipe === "rekening"
        ? tulis([b.kode, b.uraian, null, null, null, null, b.jumlah], { bold: true })
        : tulis([null, b.teks, null, null, null, null, b.jumlah], { bold: b.tipe === "kelompok" });
      ws.mergeCells(r.number, 2, r.number, 6);
      r.getCell(7).numFmt = RUPIAH;
    }
  }
  const tot = tulis(["Jumlah :", null, null, null, null, null, d.totalAnggaran], { bold: true });
  ws.mergeCells(tot.number, 1, tot.number, 6);
  tot.getCell(1).alignment = { horizontal: "right" };
  tot.getCell(7).numFmt = RUPIAH;
  for (let i = awal; i <= tot.number; i++) ws.getRow(i).eachCell({ includeEmpty: true }, (cell) => { cell.border = KOTAK; });
  const masukan = ws.getRow(barisMasukan).getCell(7);
  masukan.value = { formula: `G${tot.number}`, result: d.totalAnggaran };
  masukan.numFmt = RUPIAH;

  ws.addRow([]);
  tulis([null, null, null, null, `Kab. Tulang Bawang, ${c.skpdTtd ? c.skpdTtd.createdAt.toLocaleDateString("id-ID", { dateStyle: "long" }) : "...................."}`], { merge: [5, 7], center: true });
  tulis([null, null, null, null, c.skpdTtd?.jabatan ?? d.penandatangan?.jabatan ?? `Kepala ${d.skpd.nama}`], { merge: [5, 7], center: true });
  ws.addRow([]); ws.addRow([]);
  tulis([null, null, null, null, c.skpdTtd?.nama ?? d.penandatangan?.namaLengkap ?? "...................."], { merge: [5, 7], center: true, bold: true });
  tulis([null, null, null, null, `NIP. ${c.skpdTtd?.nip ?? d.penandatangan?.nip ?? ""}`], { merge: [5, 7], center: true });
  ws.addRow([]);
  tulis(["Pemeriksa PRA-RKA"], { bold: true, merge: [1, 7] });
  tulis(["Tahap", "Nama", "NIP", null, "Jabatan", null, "Waktu tanda tangan"], { bold: true });
  for (const p of c.pemeriksa) {
    tulis([p.tahap, p.ttd?.nama ?? "-", p.ttd?.nip ?? "-", null, p.ttd?.jabatan ?? "-", null, p.ttd ? p.ttd.createdAt.toISOString() : "-"]);
  }
  ws.addRow([]);
  tulis([`Dicetak dari aplikasi ${NAMA_APLIKASI} (PRA-RKA, bukan cetakan SIPD) · versi ${d.versi}${c.snapshotSha256 ? ` · SHA-256 isian ${c.snapshotSha256}` : ""}`], { merge: [1, 7] });

  const jejak = tandaiPengunduh(wb, auth.user);
  tulis([jejak], { merge: [1, 7], bold: true }).getCell(1).font = { name: "Arial", size: 9, bold: true, color: { argb: "FFC0392B" } };

  const buf = await wb.xlsx.writeBuffer();
  await audit(auth.user.id, "ekspor", "pra_rka", id, { versi: d.versi });
  const nama = `PRA-RKA_${d.tahun}_${d.subKegiatanKode}_v${d.versi}.xlsx`;
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nama}"`,
    },
  });
}
