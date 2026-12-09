"use client";

import { Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Combobox } from "@/components/Combobox";

type Sub = { kode: string; kodeMaster: string; uraian: string; indikator: string; satuan: string; kinerja: string };

export function PilihSubKegiatan() {
  const router = useRouter();
  const [sub, setSub] = useState<Sub | null>(null);
  const [kirim, setKirim] = useState(false);
  const [err, setErr] = useState<{ message: string; id?: string } | null>(null);

  async function buat() {
    if (!sub) return;
    setKirim(true);
    setErr(null);
    const res = await fetch("/api/pra-rka", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subKegiatanKode: sub.kode }),
    });
    const body = await res.json();
    setKirim(false);
    if (!res.ok) { setErr(body); return; }
    router.push(`/pra-rka/${body.id}`);
  }

  return (
    <div className="space-y-5">
      <div>
        <label className="label">Sub kegiatan</label>
        <Combobox<Sub>
          endpoint="/api/master/sub-kegiatan"
          value={sub}
          placeholder="Pilih sub kegiatan sesuai bidang urusan SKPD…"
          onSelect={setSub}
          render={(s) => (
            <>
              <span className="font-mono text-xs text-muted">{s.kode}</span> <span className="text-heading">{s.uraian}</span>
              <span className="block text-xs text-muted">Keluaran: {s.indikator} ({s.satuan})</span>
            </>
          )}
        />
        <p className="mt-1 text-xs text-muted">
          Hanya sub kegiatan aktif pada bidang urusan SKPD Anda dan sub kegiatan penunjang lintas urusan yang dapat dipilih.
        </p>
      </div>
      {sub && (
        <div className="rounded-md border border-line p-4">
          <p className="mb-2 flex items-center gap-1 text-xs font-semibold text-heading"><Lock size={13} /> Dikunci dari Kepmendagri</p>
          <dl className="grid gap-2 text-sm sm:grid-cols-[180px_1fr]">
            <dt className="text-muted">Kode</dt><dd className="font-mono">{sub.kode}{sub.kodeMaster !== sub.kode && <span className="ml-2 text-xs text-muted">(master {sub.kodeMaster})</span>}</dd>
            <dt className="text-muted">Kinerja</dt><dd>{sub.kinerja}</dd>
            <dt className="text-muted">Indikator keluaran</dt><dd>{sub.indikator}</dd>
            <dt className="text-muted">Satuan</dt><dd>{sub.satuan}</dd>
          </dl>
        </div>
      )}
      {err && (
        <div className="rounded-md bg-danger-soft px-4 py-3 text-danger-ink">
          {err.message} {err.id && <Link href={`/pra-rka/${err.id}`} className="font-semibold underline">Buka PRA-RKA tersebut</Link>}
        </div>
      )}
      <button onClick={buat} disabled={!sub || kirim} className="btn btn-primary">
        {kirim && <Loader2 size={16} className="animate-spin" />} Buat PRA-RKA
      </button>
    </div>
  );
}
