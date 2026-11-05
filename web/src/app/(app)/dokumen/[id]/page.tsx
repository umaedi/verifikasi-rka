import { CircleAlert, Download, Info, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteDocumentButton } from "@/components/DeleteDocumentButton";
import { FindingsPanel, type FindingView } from "@/components/FindingsPanel";
import { ProgressStepper } from "@/components/ProgressStepper";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rupiah, STATUS_DOKUMEN, tanggal, waktu } from "@/lib/format";
import type { Step } from "@/lib/progress";
import { BATAS, BOBOT, RULE_BY_ID } from "@/lib/rules";

export const metadata = { title: "Hasil verifikasi" };

type HeaderField = { nilai?: string; kode?: string; uraian?: string; halaman?: number };

function SkorRing({ skor }: { skor: number }) {
  const warna = skor >= 80 ? "#71dd37" : skor >= 60 ? "#ffab00" : "#ff3e1d";
  const r = 52;
  const k = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 128 128" className="h-36 w-36">
      <circle cx="64" cy="64" r={r} fill="none" stroke="#ebeef0" strokeWidth="12" />
      <circle
        cx="64" cy="64" r={r} fill="none" stroke={warna} strokeWidth="12" strokeLinecap="round"
        strokeDasharray={k} strokeDashoffset={k * (1 - skor / 100)} transform="rotate(-90 64 64)"
      />
      <text x="64" y="62" textAnchor="middle" className="fill-heading text-[30px] font-bold">{skor}</text>
      <text x="64" y="84" textAnchor="middle" className="fill-muted text-[11px]">dari 100</text>
    </svg>
  );
}

export default async function DokumenPage({ params }: PageProps<"/dokumen/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const doc = await prisma.document.findUnique({
    where: { id },
    include: {
      uploadedBy: { select: { nama: true } },
      findings: { orderBy: { urutan: "asc" }, include: { reviewedBy: { select: { nama: true } } } },
    },
  });
  if (!doc) notFound();

  const st = STATUS_DOKUMEN[doc.status];
  const selesai = doc.skor !== null;
  const header = ((doc.ekstraksi as { header?: Record<string, HeaderField> } | null)?.header ?? {});
  const cakupan = (doc.cakupanRule ?? {}) as Record<string, string>;
  const findings: FindingView[] = doc.findings.map((f) => ({
    id: f.id, ruleId: f.ruleId, severity: f.severity, pesan: f.pesan, halaman: f.halaman, baris: f.baris,
    kode: f.kode, diharapkan: f.diharapkan, aktual: f.aktual, rujukan: f.rujukan,
    masterProvisional: f.masterProvisional, status: f.status, note: f.note,
    reviewedBy: f.reviewedBy?.nama ?? null, reviewedAt: f.reviewedAt?.toISOString() ?? null,
  }));
  const ditinjau = findings.filter((f) => f.status !== "OPEN").length;
  const nonaktif = findings.filter((f) => f.ruleId === "VR-02");
  const identitas: [string, string | undefined][] = [
    ["Nomor dokumen", header["Nomor DPPA"]?.nilai ?? header["Nomor DPA"]?.nilai ?? header["Nomor RKA"]?.nilai],
    ["Organisasi", header["Organisasi"]?.nilai],
    ["Program", header["Program"]?.nilai],
    ["Kegiatan", header["Kegiatan"]?.nilai],
    ["Sub kegiatan", header["Sub Kegiatan"]?.nilai],
    ["Sumber pendanaan", header["Sumber Pendanaan"]?.nilai],
    ["Lokasi", header["Lokasi"]?.nilai],
    ["Waktu pelaksanaan", header["Waktu Pelaksanaan"]?.nilai],
  ];

  return (
    <>
      <PageHeader
        crumbs={<><Link href="/" className="hover:text-primary">Beranda</Link> / Hasil verifikasi</>}
        title={doc.fileName}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={st.tone}>{st.label}</Badge>
            <span>{doc.jenis} TA {doc.tahunAnggaran}</span>·
            <span>diunggah {doc.uploadedBy.nama}, {waktu(doc.createdAt)}</span>
          </span>
        }
        action={
          <div className="flex gap-2">
            {user.role === "admin" && <DeleteDocumentButton documentId={doc.id} fileName={doc.fileName} />}
            {selesai && (
              <a href={`/api/dokumen/${doc.id}/ekspor`} className="btn btn-primary">
                <Download size={16} /> Ekspor Excel
              </a>
            )}
          </div>
        }
      />

      <Card title="Alur proses verifikasi" className="mb-6">
        <ProgressStepper
          // dipasang ulang dengan data server terbaru setiap status berubah (mis. setelah proses ulang)
          key={`${doc.status}-${doc.processedAt?.toISOString() ?? ""}`}
          documentId={doc.id}
          status={doc.status}
          progress={doc.progress as Step[]}
          error={doc.errorMessage}
        />
      </Card>

      {selesai && (
        <>
          <div className="mb-6 grid gap-6 lg:grid-cols-[300px_1fr]">
            <Card title="Skor kepatuhan" bodyClass="flex flex-col items-center p-5 text-center">
              <SkorRing skor={doc.skor!} />
              <p className="mt-2 text-xs text-muted">
                100 − {BOBOT.E}×Error − {BOBOT.W}×Warning (maks. {BATAS.W} per rule) − {BOBOT.I}×Info (maks. {BATAS.I} per rule). Temuan yang diabaikan / salah deteksi tidak dihitung.
              </p>
              <p className="mt-3 text-xs">
                Ditinjau <b className="text-heading">{ditinjau}</b> dari {findings.length} temuan
              </p>
            </Card>
            <div className="grid gap-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <StatCard tone="danger" icon={<CircleAlert size={20} />} label="Error — wajib diperbaiki" value={doc.jumlahE} />
                <StatCard tone="warning" icon={<TriangleAlert size={20} />} label="Warning — perlu justifikasi" value={doc.jumlahW} />
                <StatCard tone="info" icon={<Info size={20} />} label="Info — catatan" value={doc.jumlahI} />
              </div>
              {nonaktif.length > 0 && (
                <div className="card border-l-4 border-danger p-4">
                  <p className="font-semibold text-danger-ink">Kode tidak aktif / bermasalah dipakai</p>
                  {nonaktif.map((f) => (
                    <p key={f.id} className="mt-1 text-sm">
                      <span className="font-mono text-heading">{f.kode}</span> — {f.pesan.split(". Pada tanggal")[0]}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mb-6 grid gap-6 xl:grid-cols-[1fr_380px]">
            <Card title="Identitas dokumen (hasil ekstraksi)">
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {identitas.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-muted">{k}</dt>
                    <dd className="text-heading">{v || "-"}</dd>
                  </div>
                ))}
                <div>
                  <dt className="text-xs text-muted">Total anggaran (setelah)</dt>
                  <dd className="font-semibold text-heading">{rupiah(doc.totalAnggaran)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Tanggal dokumen · tanggal acuan master</dt>
                  <dd className="text-heading">{tanggal(doc.tanggalDokumen)} · {tanggal(doc.tanggalAcuan)}</dd>
                </div>
              </dl>
            </Card>
            <Card title="Cakupan rule">
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(cakupan).map(([r, v]) => (
                  <span key={r} title={`${RULE_BY_ID[r]?.judul ?? r}: ${v}`}>
                    <Badge tone={v === "dievaluasi" ? "success" : "secondary"}>{r}</Badge>
                  </span>
                ))}
              </div>
              {Object.entries(cakupan).filter(([, v]) => v !== "dievaluasi").map(([r, v]) => (
                <p key={r} className="mt-2 text-xs text-muted">{r}: {v}</p>
              ))}
              <p className="mt-3 text-xs text-muted">Versi mesin {doc.engineVersion} · selesai {waktu(doc.processedAt)}</p>
            </Card>
          </div>

          <Card title={`Temuan (${findings.length})`} bodyClass="">
            <FindingsPanel documentId={doc.id} fileName={doc.fileName} findings={findings} />
          </Card>
        </>
      )}
    </>
  );
}
