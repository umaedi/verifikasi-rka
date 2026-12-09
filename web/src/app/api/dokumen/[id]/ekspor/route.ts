import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api";
import { AKSES } from "@/lib/peran";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SEVERITY_LABEL, STATUS_TEMUAN, tanggal } from "@/lib/format";
import { RULE_BY_ID } from "@/lib/rules";
import { NAMA_APLIKASI } from "@/lib/aplikasi";
import { tandaiPengunduh } from "@/lib/jejakExcel";

const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FF16A085" } } as const;

export async function GET(_req: Request, ctx: RouteContext<"/api/dokumen/[id]/ekspor">) {
  const auth = await apiUser(AKSES.verifikasiPdf);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const doc = await prisma.document.findUnique({
    where: { id },
    include: {
      findings: { orderBy: { urutan: "asc" }, include: { reviewedBy: { select: { nama: true } } } },
      uploadedBy: { select: { nama: true } },
    },
  });
  if (!doc) return NextResponse.json({ message: "Dokumen tidak ditemukan." }, { status: 404 });
  if (doc.skor === null) return NextResponse.json({ message: "Dokumen belum selesai diverifikasi." }, { status: 409 });

  const wb = new ExcelJS.Workbook();
  wb.creator = NAMA_APLIKASI;

  const ring = wb.addWorksheet("Ringkasan");
  ring.columns = [{ width: 30 }, { width: 90 }];
  const baris: [string, string | number][] = [
    ["Berkas", doc.fileName],
    ["SHA-256", doc.sha256],
    ["Jenis / tahun anggaran", `${doc.jenis} ${doc.tahunAnggaran}`],
    ["SKPD", doc.skpd ?? "-"],
    ["Sub kegiatan", `${doc.subKegiatanKode ?? "-"} ${doc.subKegiatanUraian ?? ""}`],
    ["Tanggal dokumen", tanggal(doc.tanggalDokumen)],
    ["Tanggal acuan master", tanggal(doc.tanggalAcuan)],
    ["Skor kepatuhan", doc.skor],
    ["Jumlah Error / Warning / Info", `${doc.jumlahE} / ${doc.jumlahW} / ${doc.jumlahI}`],
    ["Diunggah oleh", doc.uploadedBy.nama],
    ["Versi mesin", doc.engineVersion ?? "-"],
    ["Catatan master", "Master Kepmendagri 050-5889/2021 + Perubahan I–IV, status provisional (menunggu validasi BPKAD)."],
  ];
  ring.addRows(baris);
  ring.getColumn(1).font = { bold: true };

  const ws = wb.addWorksheet("Temuan");
  ws.columns = [
    { header: "No", key: "no", width: 5 },
    { header: "Severity", key: "sev", width: 10 },
    { header: "Rule", key: "rule", width: 8 },
    { header: "Judul rule", key: "judul", width: 34 },
    { header: "Hal.", key: "hal", width: 6 },
    { header: "Baris / item", key: "baris", width: 30 },
    { header: "Kode", key: "kode", width: 22 },
    { header: "Pesan", key: "pesan", width: 70 },
    { header: "Diharapkan", key: "exp", width: 40 },
    { header: "Aktual", key: "act", width: 40 },
    { header: "Rujukan", key: "ref", width: 45 },
    { header: "Master provisional", key: "prov", width: 12 },
    { header: "Status review", key: "status", width: 16 },
    { header: "Catatan", key: "note", width: 40 },
    { header: "Direview oleh", key: "rev", width: 22 },
  ];
  doc.findings.forEach((f, i) =>
    ws.addRow({
      no: i + 1,
      sev: SEVERITY_LABEL[f.severity],
      rule: f.ruleId,
      judul: RULE_BY_ID[f.ruleId]?.judul ?? "",
      hal: f.halaman,
      baris: f.baris,
      kode: f.kode,
      pesan: f.pesan,
      exp: f.diharapkan,
      act: f.aktual,
      ref: f.rujukan,
      prov: f.masterProvisional ? "Ya" : "",
      status: STATUS_TEMUAN[f.status],
      note: f.note,
      rev: f.reviewedBy?.nama,
    }),
  );
  ws.getRow(1).eachCell((c) => {
    c.fill = HEADER_FILL;
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
  });
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: "A1", to: "O1" };
  ws.eachRow((r) => (r.alignment = { vertical: "top", wrapText: true }));

  const cak = wb.addWorksheet("Cakupan rule");
  cak.columns = [{ header: "Rule", width: 10 }, { header: "Status", width: 70 }];
  Object.entries((doc.cakupanRule ?? {}) as Record<string, string>).forEach(([k, v]) => cak.addRow([k, v]));
  cak.getRow(1).font = { bold: true };

  const jejak = tandaiPengunduh(wb, auth.user);
  ring.addRow(["Diunduh oleh", jejak]).getCell(2).font = { bold: true, color: { argb: "FFC0392B" } };

  const buf = await wb.xlsx.writeBuffer();
  await audit(auth.user.id, "export", "document", id, { format: "xlsx" });
  const nama = `temuan-${doc.fileName.replace(/\.pdf$/i, "").replace(/[^\w.-]+/g, "-")}.xlsx`;
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nama}"`,
    },
  });
}
