"use client";

import { CheckCircle2, CircleAlert, FileUp, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge, Card, SeverityBadge } from "@/components/ui";
import { rupiah, waktu } from "@/lib/format";

type Selisih = { level: "E" | "W"; bagian: string; pesan: string; pra: string | null; sipd: string | null };
type Hasil = {
  selisih: Selisih[];
  ringkasan: { E: number; W: number; item_cocok: number; item_pra: number; item_sipd: number; total_pra: number; total_sipd: number | null };
};
export type Pencocokan = {
  id: string;
  versi: number;
  fileName: string;
  status: "ANTRE" | "PROSES" | "SESUAI" | "TIDAK_SESUAI" | "GAGAL";
  hasil: Hasil | null;
  galat: string | null;
  createdAt: string;
  uploadedBy: { nama: string };
};

const STATUS = {
  ANTRE: { label: "Antre", tone: "secondary" },
  PROSES: { label: "Diproses", tone: "info" },
  SESUAI: { label: "Sesuai SIPD", tone: "success" },
  TIDAK_SESUAI: { label: "Berbeda dengan SIPD", tone: "danger" },
  GAGAL: { label: "Gagal dibaca", tone: "warning" },
} as const;

export function PencocokanSipd({ praId, bisaUnggah, awal }: { praId: string; bisaUnggah: boolean; awal: Pencocokan[] }) {
  const [daftar, setDaftar] = useState(awal);
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const terbaru = daftar[0];
  const berjalan = terbaru && (terbaru.status === "ANTRE" || terbaru.status === "PROSES");

  useEffect(() => {
    if (!berjalan) return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/pra-rka/${praId}/pencocokan`, { cache: "no-store" });
      if (res.ok) setDaftar((await res.json()).data);
    }, 1500);
    return () => clearInterval(t);
  }, [berjalan, praId]);

  async function unggah(e: React.FormEvent) {
    e.preventDefault();
    const f = input.current?.files?.[0];
    if (!f) return setPesan("Pilih berkas PDF cetakan RKA dari SIPD.");
    setSibuk(true);
    setPesan(null);
    const fd = new FormData();
    fd.append("file", f);
    const res = await fetch(`/api/pra-rka/${praId}/pencocokan`, { method: "POST", body: fd });
    const body = await res.json().catch(() => ({ message: `Server mengembalikan HTTP ${res.status}.` }));
    setSibuk(false);
    if (!res.ok) return setPesan(body.message);
    if (input.current) input.current.value = "";
    const r = await fetch(`/api/pra-rka/${praId}/pencocokan`, { cache: "no-store" });
    if (r.ok) setDaftar((await r.json()).data);
  }

  return (
    <Card title="Pencocokan dengan SIPD" className="mt-6">
      <p className="mb-4 text-sm text-muted">
        Setelah PRA-RKA diinput ke SIPD, unggah PDF <b>Cetak RKA Rincian Belanja</b> sub kegiatan ini dari SIPD. Sistem membaca
        cetakan lalu membandingkan kepala, indikator, rekening, dan setiap item belanja dengan PRA-RKA yang disetujui.
      </p>
      {bisaUnggah && (
        <form onSubmit={unggah} className="mb-4 flex flex-wrap items-center gap-2">
          <input ref={input} type="file" accept="application/pdf,.pdf" className="input max-w-md" disabled={sibuk || berjalan} />
          <button className="btn btn-primary" disabled={sibuk || berjalan}>
            {sibuk ? <Loader2 size={16} className="animate-spin" /> : <FileUp size={16} />} Unggah &amp; cocokkan
          </button>
          {pesan && <span className="text-xs text-danger-ink">{pesan}</span>}
        </form>
      )}

      {!terbaru && <p className="text-sm text-muted">Belum ada cetakan SIPD yang diunggah.</p>}
      {terbaru && (
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={STATUS[terbaru.status].tone}>{STATUS[terbaru.status].label}</Badge>
            <span className="text-heading">{terbaru.fileName}</span>
            <span className="text-xs text-muted">· {waktu(terbaru.createdAt)} oleh {terbaru.uploadedBy.nama} · PRA-RKA v{terbaru.versi}</span>
          </div>
          {berjalan && <p className="flex items-center gap-2 text-sm text-info-ink"><Loader2 size={15} className="animate-spin" /> Membaca cetakan SIPD…</p>}
          {terbaru.status === "GAGAL" && <p className="rounded bg-warning-soft px-3 py-2 text-sm text-warning-ink">{terbaru.galat}</p>}
          {terbaru.hasil && <HasilPencocokan h={terbaru.hasil} />}
        </div>
      )}
      {daftar.length > 1 && (
        <details className="mt-4 text-xs text-muted">
          <summary className="cursor-pointer">Unggahan sebelumnya ({daftar.length - 1})</summary>
          <ul className="mt-2 space-y-1">
            {daftar.slice(1).map((p) => (
              <li key={p.id}><Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge> {p.fileName} · {waktu(p.createdAt)}</li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}

function HasilPencocokan({ h }: { h: Hasil }) {
  const r = h.ringkasan;
  return (
    <>
      <p className={`mb-3 flex items-center gap-2 font-semibold ${r.E ? "text-danger-ink" : "text-success-ink"}`}>
        {r.E ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}
        {r.E ? `${r.E} selisih harus diperbaiki di SIPD` : "Isian SIPD sesuai PRA-RKA yang disetujui"}
        {r.W > 0 && <span className="font-normal text-muted">· {r.W} catatan teks</span>}
      </p>
      <p className="mb-3 text-xs text-muted">
        Item cocok {r.item_cocok} dari {r.item_pra} (SIPD {r.item_sipd} item) · Total PRA-RKA {rupiah(r.total_pra)} · Total SIPD {rupiah(r.total_sipd)}
      </p>
      {h.selisih.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-muted"><tr><th className="py-1 pr-2">Tingkat</th><th className="pr-2">Bagian</th><th className="pr-2">Selisih</th><th className="pr-2">PRA-RKA</th><th>SIPD</th></tr></thead>
            <tbody>
              {h.selisih.map((s, i) => (
                <tr key={i} className="border-t border-line align-top">
                  <td className="py-1.5 pr-2"><SeverityBadge s={s.level} /></td>
                  <td className="pr-2">{s.bagian}</td>
                  <td className="pr-2 text-heading">{s.pesan}</td>
                  <td className="pr-2">{s.pra ?? "-"}</td>
                  <td>{s.sipd ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
