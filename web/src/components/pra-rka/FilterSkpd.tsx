"use client";

import { Check, ChevronDown, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

export type OpsiSkpd = { id: number; nama: string; jumlah: number };

/**
 * Pilihan SKPD dengan pencarian nama (gaya select2) untuk daftar PRA-RKA pemeriksa dan admin.
 * Pilihan disimpan di parameter ?skpd= sehingga filter status tetap berlaku.
 */
export function FilterSkpd({ opsi, pilih }: { opsi: OpsiSkpd[]; pilih: number | null }) {
  const router = useRouter();
  const jalur = usePathname();
  const params = useSearchParams();
  const [buka, setBuka] = useState(false);
  const [q, setQ] = useState("");
  const [aktif, setAktif] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const daftar = useRef<HTMLUListElement>(null);
  const idDaftar = useId();

  const terpilih = opsi.find((o) => o.id === pilih) ?? null;
  const hasil = useMemo(() => {
    const kata = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return opsi.filter((o) => kata.every((k) => o.nama.toLowerCase().includes(k)));
  }, [opsi, q]);

  useEffect(() => {
    const tutup = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setBuka(false); };
    document.addEventListener("mousedown", tutup);
    return () => document.removeEventListener("mousedown", tutup);
  }, []);

  function terapkan(id: number | null) {
    const p = new URLSearchParams(params.toString());
    if (id === null) p.delete("skpd"); else p.set("skpd", String(id));
    p.delete("dihapus");
    const qs = p.toString();
    router.push(qs ? `${jalur}?${qs}` : jalur);
    setBuka(false);
    setQ("");
  }

  const geser = (n: number) => {
    if (!hasil.length) return;
    const i = (aktif + n + hasil.length) % hasil.length;
    setAktif(i);
    daftar.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div ref={ref} className="relative w-full max-w-md">
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => setBuka((b) => !b)} aria-haspopup="listbox" aria-expanded={buka}
          className="input flex items-center justify-between gap-2 text-left">
          <span className={`min-w-0 truncate ${terpilih ? "text-heading" : "text-muted"}`}>
            {terpilih ? terpilih.nama : "Semua SKPD"}
          </span>
          <ChevronDown size={16} className="shrink-0 text-muted" />
        </button>
        {terpilih && (
          <button type="button" onClick={() => terapkan(null)} className="btn btn-outline btn-sm !px-2" title="Hapus filter SKPD" aria-label="Hapus filter SKPD">
            <X size={15} />
          </button>
        )}
      </div>
      {buka && (
        <div className="card absolute left-0 z-30 mt-1 w-full min-w-[320px] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <Search size={15} className="text-muted" />
            <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setAktif(0); }} placeholder="Cari nama SKPD…"
              className="w-full outline-none" role="combobox" aria-expanded={true} aria-controls={idDaftar} aria-autocomplete="list"
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); geser(1); }
                else if (e.key === "ArrowUp") { e.preventDefault(); geser(-1); }
                else if (e.key === "Enter" && hasil[aktif]) { e.preventDefault(); terapkan(hasil[aktif].id); }
                else if (e.key === "Escape") setBuka(false);
              }} />
          </div>
          <ul ref={daftar} id={idDaftar} role="listbox" className="max-h-72 overflow-y-auto py-1">
            {!q && (
              <li role="option" aria-selected={!terpilih}>
                <button type="button" onClick={() => terapkan(null)} className="flex w-full items-center justify-between px-3 py-1.5 text-left text-sm hover:bg-page">
                  <span className="text-muted">Semua SKPD</span>
                  {!terpilih && <Check size={14} className="text-primary" />}
                </button>
              </li>
            )}
            {hasil.length === 0 && <li className="px-3 py-2 text-xs text-muted">Tidak ada SKPD yang cocok.</li>}
            {hasil.map((o, i) => (
              <li key={o.id} role="option" aria-selected={o.id === pilih} data-i={i}>
                <button type="button" onClick={() => terapkan(o.id)} onMouseEnter={() => setAktif(i)}
                  className={`flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left text-sm ${i === aktif ? "bg-page" : ""}`}>
                  <span className="min-w-0">{o.nama}</span>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                    {o.jumlah}
                    {o.id === pilih && <Check size={14} className="text-primary" />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
