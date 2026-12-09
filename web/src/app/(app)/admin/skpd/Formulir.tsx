"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";
import { type HasilSkpd, simpanSkpd } from "./aksi";

function Pesan({ h }: { h: HasilSkpd }) {
  if (h?.galat) return <p className="rounded bg-danger-soft px-3 py-2 text-xs text-danger-ink" role="alert">{h.galat}</p>;
  if (h?.ok) return <p className="rounded bg-success-soft px-3 py-2 text-xs text-success-ink" role="status">{h.ok}</p>;
  return null;
}

export function FormSkpd({ awal }: { awal: { id: number; nama: string; kode: string; singkatan: string | null; status: string; kodeDummy: boolean } | null }) {
  const [h, aksi, sibuk] = useActionState(simpanSkpd, null);
  return (
    <form action={aksi} className="space-y-3">
      {awal && <input type="hidden" name="id" value={awal.id} />}
      <Pesan h={h} />
      <div className="grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2">
          <label className="label">Nama SKPD</label>
          <input name="nama" required defaultValue={awal?.nama} className="input" />
        </div>
        <div>
          <label className="label">Kode SKPD (SIPD)</label>
          <input name="kode" required defaultValue={awal?.kode} placeholder="2.16.2.20.2.21.17.0000" className="input font-mono" />
          {awal?.kodeDummy && <p className="mt-1 text-xs text-warning-ink">Kode masih dummy (dari SIAPTUBA kosong); ganti dengan kode SIPD.</p>}
        </div>
        <div>
          <label className="label">Singkatan</label>
          <input name="singkatan" defaultValue={awal?.singkatan ?? ""} className="input" placeholder="mis. Diskominfo" />
        </div>
        <div>
          <label className="label">Status</label>
          <select name="status" defaultValue={awal?.status ?? "aktif"} className="input">
            <option value="aktif">Aktif</option>
            <option value="nonaktif">Nonaktif</option>
          </select>
        </div>
      </div>
      <button disabled={sibuk} className="btn btn-primary btn-sm">{sibuk && <Loader2 size={14} className="animate-spin" />} {awal ? "Simpan SKPD" : "Tambah SKPD"}</button>
    </form>
  );
}
