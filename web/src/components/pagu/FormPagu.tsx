"use client";

import { Loader2, Save } from "lucide-react";
import { useActionState, useState } from "react";
import { type HasilPagu, simpanPaguBidang, simpanPaguSkpd } from "@/lib/paguAksi";

const fmt = (v: number | null) => (v == null ? "" : new Intl.NumberFormat("id-ID").format(v));
const rp = (v: number) => `Rp${new Intl.NumberFormat("id-ID").format(v)}`;
const angka = (t: string) => (t.replace(/\D/g, "") === "" ? null : Number(t.replace(/\D/g, "")));

/** Input rupiah bertitik ribuan; nilai terkirim tetap berupa teks yang diurai server. */
export function InputRupiah({ name, nilai, onChange, label, className = "" }: {
  name: string; nilai: number | null; onChange?: (v: number | null) => void; label: string; className?: string;
}) {
  const [teks, setTeks] = useState(fmt(nilai));
  return (
    <div className={`relative ${className}`}>
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs text-muted">Rp</span>
      <input name={name} inputMode="numeric" aria-label={label} value={teks} placeholder="belum ditetapkan"
        onChange={(e) => { const v = angka(e.target.value); setTeks(fmt(v)); onChange?.(v); }}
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

type BarisBidang = { id: number; nama: string; aktif: boolean; pagu: number | null; terpakai: number; jumlahPraRka: number };

/** Pembagian pagu SKPD ke bidang (Kepala SKPD): semua baris disimpan sekaligus. */
export function FormPaguBidang({ paguSkpd, bidang }: { paguSkpd: number; bidang: BarisBidang[] }) {
  const [h, aksi, sibuk] = useActionState(simpanPaguBidang, null);
  const [nilai, setNilai] = useState<Record<number, number | null>>(Object.fromEntries(bidang.map((b) => [b.id, b.pagu])));
  const total = Object.values(nilai).reduce<number>((s, v) => s + (v ?? 0), 0);
  const sisa = paguSkpd - total;
  return (
    <form action={aksi} className="space-y-4">
      <div className="overflow-x-auto">
        <table className="tbl text-sm">
          <thead><tr><th>Bidang</th><th className="w-64">Pagu bidang</th><th className="text-right">PRA-RKA</th><th className="text-right">Sisa bidang</th></tr></thead>
          <tbody>
            {bidang.map((b) => {
              const p = nilai[b.id];
              const s = (p ?? 0) - b.terpakai;
              return (
                <tr key={b.id} className={b.aktif ? "" : "opacity-60"}>
                  <td>
                    <span className="font-semibold text-heading">{b.nama}</span>{!b.aktif && <span className="ml-1 text-xs text-muted">(nonaktif)</span>}
                    <p className="text-xs text-muted">{b.jumlahPraRka} PRA-RKA</p>
                  </td>
                  <td><InputRupiah name={`nilai_${b.id}`} nilai={b.pagu} label={`Pagu ${b.nama}`} onChange={(v) => setNilai((x) => ({ ...x, [b.id]: v }))} /></td>
                  <td className="text-right whitespace-nowrap">{rp(b.terpakai)}</td>
                  <td className={`text-right font-semibold whitespace-nowrap ${p == null ? "text-muted" : s < 0 ? "text-danger-ink" : "text-heading"}`}>
                    {p == null ? "-" : rp(s)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-page font-semibold text-heading">
              <td>Total dibagi</td>
              <td className={`text-right ${sisa < 0 ? "text-danger-ink" : ""}`}>{rp(total)}</td>
              <td colSpan={2} className={`text-right ${sisa < 0 ? "text-danger-ink" : sisa > 0 ? "text-warning-ink" : "text-success-ink"}`}>
                {sisa < 0 ? `Melebihi pagu SKPD ${rp(-sisa)}` : sisa > 0 ? `Belum dibagi ${rp(sisa)}` : "Seluruh pagu terbagi"}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <Pesan h={h} />
      <button disabled={sibuk || sisa < 0} className="btn btn-primary">
        {sibuk ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Simpan pembagian
      </button>
      {sisa < 0 && <p className="text-xs text-danger-ink">Kurangi pembagian sampai totalnya tidak melebihi pagu SKPD.</p>}
    </form>
  );
}
