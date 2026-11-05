"use client";

import { ChevronDown, Loader2, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Dropdown dengan pencarian ke endpoint master (respons {data: T[]}). Hanya nilai dari daftar yang dapat dipilih. */
export function Combobox<T extends { kode: string; uraian: string }>({
  endpoint, value, placeholder, onSelect, disabled, render,
}: {
  endpoint: string;
  value: { kode: string; uraian: string } | null;
  placeholder: string;
  onSelect: (item: T) => void;
  disabled?: boolean;
  render?: (item: T) => React.ReactNode;
}) {
  const [buka, setBuka] = useState(false);
  const [q, setQ] = useState("");
  const [data, setData] = useState<T[]>([]);
  const [muat, setMuat] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!buka) return;
    const t = setTimeout(async () => {
      setMuat(true);
      const res = await fetch(`${endpoint}?q=${encodeURIComponent(q)}`);
      const body = await res.json().catch(() => ({ message: `HTTP ${res.status}` }));
      setMuat(false);
      if (!res.ok) { setErr(body.message); setData([]); return; }
      setErr(null);
      setData(body.data);
    }, 250);
    return () => clearTimeout(t);
  }, [buka, q, endpoint]);

  useEffect(() => {
    const tutup = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setBuka(false); };
    document.addEventListener("mousedown", tutup);
    return () => document.removeEventListener("mousedown", tutup);
  }, []);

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
        <div className="card absolute z-30 mt-1 w-full min-w-[420px] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <Search size={15} className="text-muted" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ketik kode atau uraian…" className="w-full outline-none" />
            {muat && <Loader2 size={15} className="animate-spin text-muted" />}
          </div>
          <ul className="max-h-72 overflow-y-auto py-1">
            {err && <li className="px-3 py-2 text-xs text-danger-ink">{err}</li>}
            {!err && !muat && data.length === 0 && <li className="px-3 py-2 text-xs text-muted">Tidak ada yang cocok.</li>}
            {data.map((d) => (
              <li key={d.kode}>
                <button
                  type="button"
                  onClick={() => { onSelect(d); setBuka(false); setQ(""); }}
                  className="w-full px-3 py-2 text-left hover:bg-primary-soft"
                >
                  {render ? render(d) : <><span className="font-mono text-xs text-muted">{d.kode}</span> <span className="text-heading">{d.uraian}</span></>}
                </button>
              </li>
            ))}
          </ul>
          <p className="border-t border-line px-3 py-1.5 text-[0.7rem] text-muted">Pilihan dari master Kepmendagri 050-5889/2021 + Perubahan I–IV</p>
        </div>
      )}
    </div>
  );
}
