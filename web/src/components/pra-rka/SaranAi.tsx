"use client";

import { Loader2, Sparkles, X } from "lucide-react";
import { useState } from "react";

export type SaranTeks = { teks: string };
export type SaranIndikator = { tolokUkur: string; target: string };
export type SaranRincian = { kelompok: string; uraian: string; spesifikasi: string; satuan: string[] };

/** Tombol ✨ pemicu saran AI untuk satu kolom; panel pilihan ditampilkan di bawah oleh <PanelSaran>. */
export function useSaranAi<T>(praId: string, kolom: string, kumpulkan: () => Record<string, unknown>) {
  const [saran, setSaran] = useState<T[] | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  async function minta() {
    setSibuk(true);
    setGalat(null);
    try {
      const r = await fetch(`/api/pra-rka/${praId}/saran`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kolom, ...kumpulkan() }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Saran AI gagal dimuat.");
      setSaran(d.saran);
    } catch (e) {
      setSaran(null);
      setGalat(e instanceof Error ? e.message : "Saran AI gagal dimuat.");
    } finally {
      setSibuk(false);
    }
  }
  const tutup = () => { setSaran(null); setGalat(null); };
  return { saran, sibuk, galat, minta, tutup };
}

export function TombolSaran({ sibuk, onClick, kecil }: { sibuk: boolean; onClick: () => void; kecil?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={sibuk} title="Minta saran isian dari asisten AI"
      className={`inline-flex shrink-0 items-center gap-1 rounded-md border border-primary/30 bg-primary-soft/60 font-semibold normal-case text-primary hover:bg-primary-soft disabled:opacity-60 ${kecil ? "px-1.5 py-1 text-[11px]" : "px-2 py-0.5 text-xs"}`}>
      {sibuk ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
      {kecil ? null : <span>Saran AI</span>}
    </button>
  );
}

export function PanelSaran<T>({ saran, galat, tutup, pilih, tampil }: {
  saran: T[] | null;
  galat: string | null;
  tutup: () => void;
  pilih: (s: T) => void;
  tampil: (s: T) => React.ReactNode;
}) {
  if (!saran && !galat) return null;
  return (
    <div className="mt-1.5 rounded-lg border border-primary/30 bg-white p-2 text-left shadow-sm">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-primary"><Sparkles size={11} /> Saran AI · pilih lalu periksa kembali</span>
        <button type="button" onClick={tutup} className="text-muted hover:text-heading" title="Tutup saran"><X size={13} /></button>
      </div>
      {galat ? (
        <p className="px-1 py-1 text-xs text-danger-ink">{galat}</p>
      ) : (
        <ul className="space-y-1">
          {saran!.map((s, i) => (
            <li key={i}>
              <button type="button" onClick={() => { pilih(s); tutup(); }}
                className="w-full rounded-md px-2 py-1.5 text-left text-xs text-body hover:bg-primary-soft/60">
                {tampil(s)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
