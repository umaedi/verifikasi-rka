"use client";

import { Loader2, Save } from "lucide-react";
import { useActionState, useState } from "react";
import { type HasilPagu, simpanPaguSkpd } from "@/lib/paguAksi";

const fmt = (v: number | null) => (v == null ? "" : new Intl.NumberFormat("id-ID").format(v));
const angka = (t: string) => (t.replace(/\D/g, "") === "" ? null : Number(t.replace(/\D/g, "")));

/** Input rupiah bertitik ribuan; nilai terkirim tetap berupa teks yang diurai server. */
export function InputRupiah({ name, nilai, label, className = "" }: {
  name: string; nilai: number | null; label: string; className?: string;
}) {
  const [teks, setTeks] = useState(fmt(nilai));
  return (
    <div className={`relative ${className}`}>
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs text-muted">Rp</span>
      <input name={name} inputMode="numeric" aria-label={label} value={teks} placeholder="belum ditetapkan"
        onChange={(e) => setTeks(fmt(angka(e.target.value)))}
        className="input !py-1.5 !pl-9 text-right font-semibold" />
    </div>
  );
}

function Pesan({ h }: { h: HasilPagu }) {
  if (!h) return null;
  return (
    <div className="space-y-1">
      {h.galat && <p className="rounded bg-danger-soft px-3 py-1.5 text-xs text-danger-ink" role="alert">{h.galat}</p>}
      {h.ok && <p className="rounded bg-success-soft px-3 py-1.5 text-xs text-success-ink" role="status">{h.ok}</p>}
      {h.peringatan && <p className="rounded bg-warning-soft px-3 py-1.5 text-xs text-warning-ink" role="status">{h.peringatan}</p>}
    </div>
  );
}

/** Satu baris pagu SKPD (BAPPERIDA). */
export function FormPaguSkpd({ skpdId, nama, pagu, catatan }: { skpdId: number; nama: string; pagu: number | null; catatan: string | null }) {
  const [h, aksi, sibuk] = useActionState(simpanPaguSkpd, null);
  return (
    <form action={aksi} className="space-y-1.5">
      <input type="hidden" name="skpdId" value={skpdId} />
      <div className="flex gap-2">
        <InputRupiah name="nilai" nilai={pagu} label={`Pagu ${nama}`} className="min-w-0 flex-1" />
        <button disabled={sibuk} className="btn btn-outline btn-sm shrink-0" title="Simpan pagu" aria-label={`Simpan pagu ${nama}`}>
          {sibuk ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
        </button>
      </div>
      <input name="catatan" defaultValue={catatan ?? ""} placeholder="Catatan/dasar penetapan (opsional)" aria-label={`Catatan pagu ${nama}`}
        className="input !py-1 text-xs" />
      <Pesan h={h} />
    </form>
  );
}
