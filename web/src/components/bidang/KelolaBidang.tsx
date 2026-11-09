"use client";

import { Loader2, Plus } from "lucide-react";
import { useActionState } from "react";
import { type HasilBidang, tambahBidang, ubahBidang } from "@/lib/bidangAksi";

// Dipakai /admin/skpd (admin, SKPD mana pun) dan /bidang (Kepala SKPD, SKPD sendiri).
function Pesan({ h }: { h: HasilBidang }) {
  if (h?.galat) return <p className="rounded bg-danger-soft px-3 py-2 text-xs text-danger-ink" role="alert">{h.galat}</p>;
  if (h?.ok) return <p className="rounded bg-success-soft px-3 py-2 text-xs text-success-ink" role="status">{h.ok}</p>;
  return null;
}

export function TambahBidang({ skpdId }: { skpdId?: number }) {
  const [h, aksi, sibuk] = useActionState(tambahBidang, null);
  return (
    <form action={aksi} className="space-y-2" key={h?.ok}>
      {skpdId && <input type="hidden" name="skpdId" value={skpdId} />}
      <Pesan h={h} />
      <div className="flex gap-2">
        <input name="nama" required placeholder="Nama bidang, mis. Bidang Aplikasi Informatika" className="input" />
        <button disabled={sibuk} className="btn btn-primary shrink-0">{sibuk ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Tambah</button>
      </div>
    </form>
  );
}

export function BarisBidang({ b, children }: { b: { id: number; nama: string; aktif: boolean; users: number; praRka: number }; children?: React.ReactNode }) {
  const [h, aksi, sibuk] = useActionState(ubahBidang, null);
  const dipakai = b.users + b.praRka > 0;
  return (
    <li className={`rounded-md border border-line p-3 ${b.aktif ? "" : "bg-page opacity-70"}`}>
      <form action={aksi} className="space-y-2">
        <input type="hidden" name="id" value={b.id} />
        <input name="nama" defaultValue={b.nama} aria-label="Nama bidang" className="input !py-1.5" />
        <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-xs whitespace-nowrap text-muted">{b.users} akun · {b.praRka} PRA-RKA{b.aktif ? "" : " · nonaktif"}</span>
        <button name="aksi" value="ubah" disabled={sibuk} className="btn btn-outline btn-sm">Simpan</button>
        <button name="aksi" value={b.aktif ? "nonaktif" : "aktif"} disabled={sibuk} className="btn btn-outline btn-sm">{b.aktif ? "Nonaktifkan" : "Aktifkan"}</button>
        {!dipakai && <button name="aksi" value="hapus" disabled={sibuk} className="btn btn-outline btn-sm hover:!border-danger hover:!text-danger-ink">Hapus</button>}
        </div>
      </form>
      {h && <div className="mt-2"><Pesan h={h} /></div>}
      {children}
    </li>
  );
}
