"use client";

import { AlertTriangle, BookOpen, Check, FileSearch, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { PdfModal } from "@/components/PdfModal";
import { Badge, Empty, SeverityBadge } from "@/components/ui";
import { STATUS_TEMUAN } from "@/lib/format";
import { RULE_BY_ID } from "@/lib/rules";

export type FindingView = {
  id: string;
  ruleId: string;
  severity: "E" | "W" | "I";
  pesan: string;
  halaman: number | null;
  baris: string | null;
  kode: string | null;
  diharapkan: string | null;
  aktual: string | null;
  rujukan: string | null;
  masterProvisional: boolean;
  status: keyof typeof STATUS_TEMUAN;
  note: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
};

const STATUS_TONE = { OPEN: "secondary", ACCEPT: "danger", OVERRIDE: "warning", FALSE_POSITIVE: "info" } as const;

export function FindingsPanel({ documentId, fileName, findings: awal }: {
  documentId: string;
  fileName: string;
  findings: FindingView[];
}) {
  const router = useRouter();
  const [findings, setFindings] = useState(awal);
  const [sev, setSev] = useState<"" | "E" | "W" | "I">("");
  const [rule, setRule] = useState("");
  const [stat, setStat] = useState("");
  const [pilih, setPilih] = useState<string | null>(awal[0]?.id ?? null);
  const [pdf, setPdf] = useState<number | null | undefined>(undefined);

  const rules = useMemo(() => [...new Set(awal.map((f) => f.ruleId))].sort(), [awal]);
  const tampil = findings.filter(
    (f) => (!sev || f.severity === sev) && (!rule || f.ruleId === rule) && (!stat || f.status === stat),
  );
  const aktif = findings.find((f) => f.id === pilih) ?? null;

  if (findings.length === 0) {
    return (
      <Empty>
        <Check className="mx-auto mb-2 text-success" size={32} />
        Tidak ada temuan. Dokumen lolos seluruh rule yang dievaluasi.
      </Empty>
    );
  }

  return (
    <div className="grid gap-0 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 border-line xl:border-r">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
          {(["", "E", "W", "I"] as const).map((s) => (
            <button
              key={s || "semua"}
              onClick={() => setSev(s)}
              className={`btn btn-sm ${sev === s ? "btn-primary" : "btn-outline"}`}
            >
              {s ? { E: "Error", W: "Warning", I: "Info" }[s] : "Semua"} ({s ? findings.filter((f) => f.severity === s).length : findings.length})
            </button>
          ))}
          <select value={rule} onChange={(e) => setRule(e.target.value)} className="input ml-auto !w-auto py-1">
            <option value="">Semua rule</option>
            {rules.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select value={stat} onChange={(e) => setStat(e.target.value)} className="input !w-auto py-1">
            <option value="">Semua status</option>
            {Object.entries(STATUS_TEMUAN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr><th>Severity</th><th>Rule</th><th>Lokasi</th><th>Temuan</th><th>Status</th></tr>
            </thead>
            <tbody>
              {tampil.map((f) => (
                <tr
                  key={f.id}
                  onClick={() => setPilih(f.id)}
                  className={`cursor-pointer ${pilih === f.id ? "!bg-primary-soft" : ""}`}
                >
                  <td><SeverityBadge s={f.severity} /></td>
                  <td className="font-semibold whitespace-nowrap text-heading">{f.ruleId}</td>
                  <td className="text-xs whitespace-nowrap">
                    {f.halaman ? `hal. ${f.halaman}` : "-"}
                    {f.kode && <div className="font-mono text-[0.7rem] text-muted">{f.kode}</div>}
                  </td>
                  <td className="min-w-[220px]">
                    <p className="line-clamp-2 text-heading">{f.pesan}</p>
                    {f.baris && <p className="text-xs text-muted">{f.baris}</p>}
                  </td>
                  <td className="whitespace-nowrap"><Badge tone={STATUS_TONE[f.status]}>{STATUS_TEMUAN[f.status]}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
          {tampil.length === 0 && <Empty>Tidak ada temuan untuk filter ini.</Empty>}
        </div>
      </div>

      <div className="p-5">
        {aktif ? (
          <Detail
            key={aktif.id}
            f={aktif}
            onPdf={() => setPdf(aktif.halaman)}
            onSaved={(upd) => {
              setFindings((xs) => xs.map((x) => (x.id === upd.id ? upd : x)));
              router.refresh();
            }}
          />
        ) : (
          <Empty>Pilih temuan untuk melihat bukti dan meninjau.</Empty>
        )}
      </div>

      {pdf !== undefined && (
        <PdfModal url={`/api/dokumen/${documentId}/pdf`} halaman={pdf} judul={fileName} onClose={() => setPdf(undefined)} />
      )}
    </div>
  );
}

function Detail({ f, onPdf, onSaved }: { f: FindingView; onPdf: () => void; onSaved: (f: FindingView) => void }) {
  const def = RULE_BY_ID[f.ruleId];
  const [status, setStatus] = useState(f.status);
  const [note, setNote] = useState(f.note ?? "");
  const [simpan, setSimpan] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setSimpan(true);
    setErr(null);
    const res = await fetch(`/api/temuan/${f.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, note }),
    });
    setSimpan(false);
    if (!res.ok) {
      setErr((await res.json()).message);
      return;
    }
    onSaved({ ...f, status, note: note || null, reviewedAt: new Date().toISOString() });
  }

  return (
    <div className="space-y-4 xl:sticky xl:top-24">
      <div>
        <div className="mb-1 flex items-start gap-2">
          <SeverityBadge s={f.severity} />
          <span className="font-semibold whitespace-nowrap text-heading">{f.ruleId}</span>
          {def && <span className="text-muted">· {def.judul}</span>}
        </div>
        <p className="text-[0.95rem] text-heading">{f.pesan}</p>
      </div>

      {(f.diharapkan || f.aktual) && (
        <div className="grid gap-2 text-sm">
          {f.diharapkan && (
            <div className="rounded-md border border-success/40 bg-success-soft/50 px-3 py-2">
              <p className="label !mb-0 !text-success-ink">Seharusnya / master</p>
              <p className="break-words text-heading">{f.diharapkan}</p>
            </div>
          )}
          {f.aktual && (
            <div className="rounded-md border border-danger/30 bg-danger-soft/50 px-3 py-2">
              <p className="label !mb-0 !text-danger-ink">Tertulis di dokumen</p>
              <p className="break-words text-heading">{f.aktual}</p>
            </div>
          )}
        </div>
      )}

      <dl className="space-y-1 text-sm">
        {f.baris && <div><dt className="inline text-muted">Lokasi: </dt><dd className="inline">{f.halaman ? `hal. ${f.halaman}, ` : ""}{f.baris}</dd></div>}
        {f.kode && <div><dt className="inline text-muted">Kode: </dt><dd className="inline font-mono">{f.kode}</dd></div>}
        {f.rujukan && <div><dt className="inline text-muted">Rujukan: </dt><dd className="inline">{f.rujukan}</dd></div>}
      </dl>

      {f.masterProvisional && (
        <p className="flex gap-2 rounded-md bg-warning-soft px-3 py-2 text-xs text-warning-ink">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          Temuan ini bersandar pada data master yang belum divalidasi BPKAD (status provisional).
        </p>
      )}

      {def && (
        <div className="rounded-md bg-page px-3 py-2 text-xs">
          <p className="mb-0.5 flex items-center gap-1 font-semibold text-heading"><BookOpen size={13} /> Cara rule ini memeriksa</p>
          <p>{def.cara}</p>
          <p className="mt-1 text-muted">Sumber: {def.sumber}</p>
        </div>
      )}

      <button onClick={onPdf} className="btn btn-outline w-full justify-center">
        <FileSearch size={16} /> Lihat di dokumen{f.halaman ? ` (hal. ${f.halaman})` : ""}
      </button>

      <div className="border-t border-line pt-4">
        <p className="label">Tinjauan verifikator</p>
        <div className="mb-3 grid grid-cols-2 gap-2">
          {(Object.keys(STATUS_TEMUAN) as (keyof typeof STATUS_TEMUAN)[]).map((k) => (
            <label key={k} className={`cursor-pointer rounded-md border px-3 py-2 text-xs ${status === k ? "border-primary bg-primary-soft font-semibold text-primary" : "border-line"}`}>
              <input type="radio" className="hidden" checked={status === k} onChange={() => setStatus(k)} />
              {STATUS_TEMUAN[k]}
            </label>
          ))}
        </div>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          className="input mb-2"
          placeholder={status === "OVERRIDE" || status === "FALSE_POSITIVE" ? "Catatan wajib: alasan temuan diabaikan / salah deteksi" : "Catatan (opsional)"}
        />
        {err && <p className="mb-2 text-xs text-danger-ink">{err}</p>}
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted">
            {f.reviewedAt && f.status !== "OPEN" ? `Ditinjau${f.reviewedBy ? ` oleh ${f.reviewedBy}` : ""}` : ""}
          </span>
          <button onClick={save} disabled={simpan} className="btn btn-primary btn-sm">
            {simpan && <Loader2 size={14} className="animate-spin" />} Simpan tinjauan
          </button>
        </div>
      </div>
    </div>
  );
}
