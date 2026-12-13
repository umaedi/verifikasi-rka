"use client";

import { ChevronDown, Info, Loader2, Search, Sparkles } from "lucide-react";
import { Fragment, useEffect, useId, useRef, useState } from "react";

/**
 * Dropdown dengan pencarian ke endpoint master (respons {data: T[], lebih?: boolean}).
 * Hanya nilai dari daftar yang dapat dipilih. Opsional:
 *   grup   judul kelompok hasil (hasil berurutan; judul muncul saat kelompok berganti)
 *   detail panel keterangan untuk opsi yang disorot (mouse, panah keyboard, atau tombol ⓘ)
 *   cariAi endpoint pencarian makna; tombol "Cari dengan AI" muncul bila kata kunci tidak menemukan apa pun (D53)
 */
export function Combobox<T extends { kode: string; uraian: string }>({
  endpoint, value, placeholder, onSelect, disabled, render, grup, detail, rataKanan, cariAi,
}: {
  endpoint: string;
  value: { kode: string; uraian: string } | null;
  placeholder: string;
  onSelect: (item: T) => void;
  disabled?: boolean;
  render?: (item: T) => React.ReactNode;
  grup?: (item: T) => { kode: string; label: React.ReactNode };
  detail?: (item: T) => React.ReactNode;
  rataKanan?: boolean;
  cariAi?: string;
}) {
  const [buka, setBuka] = useState(false);
  const [q, setQ] = useState("");
  const [data, setData] = useState<T[]>([]);
  const [lebih, setLebih] = useState(false);
  const [aktif, setAktif] = useState(0);
  const [muat, setMuat] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [hasilAi, setHasilAi] = useState(false); // data saat ini dari pencarian makna
  const [muatAi, setMuatAi] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const daftar = useRef<HTMLUListElement>(null);
  const idDaftar = useId();

  useEffect(() => {
    if (!buka) return;
    const t = setTimeout(async () => {
      setMuat(true);
      const res = await fetch(`${endpoint}?q=${encodeURIComponent(q)}`);
      const body = await res.json().catch(() => ({ message: `HTTP ${res.status}` }));
      setMuat(false);
      if (!res.ok) { setErr(body.message); setData([]); return; }
      setErr(null);
      setHasilAi(false);
      setData(body.data);
      setLebih(!!body.lebih);
      setAktif(0);
    }, 250);
    return () => clearTimeout(t);
  }, [buka, q, endpoint]);

  useEffect(() => {
    const tutup = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setBuka(false); };
    document.addEventListener("mousedown", tutup);
    return () => document.removeEventListener("mousedown", tutup);
  }, []);

  async function cariDenganAi() {
    if (!cariAi) return;
    setMuatAi(true);
    const res = await fetch(`${cariAi}?q=${encodeURIComponent(q)}`);
    const body = await res.json().catch(() => ({ message: `HTTP ${res.status}` }));
    setMuatAi(false);
    if (!res.ok) { setErr(body.message); return; }
    setErr(null);
    setData(body.data);
    setLebih(false);
    setAktif(0);
    setHasilAi(true);
  }

  const pilih = (d: T) => { onSelect(d); setBuka(false); setQ(""); };
  const geser = (n: number) => {
    if (!data.length) return;
    const i = (aktif + n + data.length) % data.length;
    setAktif(i);
    daftar.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" });
  };
  const sorot = data[aktif];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setBuka((b) => !b)}
        className="input flex items-center justify-between gap-2 text-left disabled:bg-page"
      >
        <span className={`min-w-0 truncate ${value ? "text-heading" : "text-muted"}`}>
          {value ? <><span className="font-mono text-xs">{value.kode}</span> {value.uraian}</> : placeholder}
        </span>
        {!disabled && <ChevronDown size={16} className="shrink-0 text-muted" />}
      </button>
      {buka && (
        <div className={`card absolute z-30 mt-1 overflow-hidden ${rataKanan ? "left-0 md:left-auto md:right-0" : "left-0"} ${detail
          ? "w-full md:w-[min(880px,calc(100vw-2rem))]" : "w-full min-w-[420px]"}`}>
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <Search size={15} className="text-muted" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ketik kode atau uraian…"
              className="w-full outline-none" role="combobox" aria-expanded={true} aria-controls={idDaftar} aria-autocomplete="list"
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); geser(1); }
                else if (e.key === "ArrowUp") { e.preventDefault(); geser(-1); }
                else if (e.key === "Enter" && sorot) { e.preventDefault(); pilih(sorot); }
                else if (e.key === "Escape") setBuka(false);
              }} />
            {muat && <Loader2 size={15} className="animate-spin text-muted" />}
          </div>
          <div className={detail ? "grid md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]" : ""}>
            <ul ref={daftar} id={idDaftar} role="listbox" className={`overflow-y-auto py-1 ${detail ? "max-h-[45vh] md:max-h-96" : "max-h-72"}`}>
              {err && <li className="px-3 py-2 text-xs text-danger-ink">{err}</li>}
              {!err && !muat && data.length === 0 && (
                <li className="px-3 py-2 text-xs text-muted">
                  {hasilAi ? "AI juga tidak menemukan kode yang sesuai." : "Tidak ada yang cocok."}
                  {cariAi && !hasilAi && q.trim().length >= 2 && (
                    <button type="button" onClick={cariDenganAi} disabled={muatAi}
                      className="btn btn-primary btn-sm mt-2 flex w-full justify-center">
                      {muatAi ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Cari &ldquo;{q.trim()}&rdquo; dengan AI
                    </button>
                  )}
                </li>
              )}
              {hasilAi && data.length > 0 && (
                <li className="border-b border-line bg-primary-soft/60 px-3 py-2 text-xs text-primary">
                  <span className="flex items-center gap-1 font-semibold"><Sparkles size={12} /> Hasil berdasarkan makna (AI) untuk &ldquo;{q.trim()}&rdquo;</span>
                  <span className="text-muted">Urut dari yang paling mirip. Pastikan dengan keterangan Kepmendagri sebelum memilih.</span>
                </li>
              )}
              {data.map((d, i) => {
                const g = grup?.(d);
                const judul = g && (i === 0 || grup!(data[i - 1]).kode !== g.kode);
                return (
                  <Fragment key={d.kode}>
                    {judul && <li className="sticky top-0 z-10 border-y border-line bg-page px-3 py-1.5 text-[0.7rem] font-semibold text-heading first:border-t-0">{g.label}</li>}
                    <li data-i={i} role="option" aria-selected={i === aktif} className={`flex items-stretch ${i === aktif && detail ? "bg-primary-soft" : ""}`}
                      onMouseEnter={() => setAktif(i)}>
                      <button type="button" onClick={() => pilih(d)} className="min-w-0 flex-1 px-3 py-2 text-left hover:bg-primary-soft">
                        {render ? render(d) : <><span className="font-mono text-xs text-muted">{d.kode}</span> <span className="text-heading">{d.uraian}</span></>}
                      </button>
                      {detail && (
                        // layar sentuh tidak punya hover: tampilkan keterangan tanpa memilih
                        <button type="button" onClick={() => setAktif(i)} className="px-2 text-muted hover:text-primary md:hidden" aria-label={`Keterangan ${d.kode}`}>
                          <Info size={15} />
                        </button>
                      )}
                    </li>
                  </Fragment>
                );
              })}
              {lebih && <li className="px-3 py-2 text-xs text-muted">Hanya sebagian hasil ditampilkan; persempit pencarian (mis. tambah kata kedua).</li>}
            </ul>
            {detail && (
              <div className="max-h-[30vh] overflow-y-auto border-t border-line bg-page/60 p-4 text-sm md:max-h-96 md:border-l md:border-t-0" aria-live="polite">
                {sorot ? detail(sorot) : <p className="text-xs text-muted">Arahkan kursor ke salah satu kode untuk melihat keterangannya.</p>}
              </div>
            )}
          </div>
          <p className="border-t border-line px-3 py-1.5 text-[0.7rem] text-muted">Pilihan dari master Kepmendagri 050-5889/2021 + Perubahan I–IV{detail ? " · ↑↓ untuk berpindah, Enter untuk memilih" : ""}</p>
        </div>
      )}
    </div>
  );
}
