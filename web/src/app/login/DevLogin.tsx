"use client";

import { useState } from "react";
import { LINGKUP_PERAN, PERAN_LABEL } from "@/lib/peran";
import type { Role } from "@/generated/prisma/enums";

const PERAN: Role[] = ["operator_skpd", "kepala_bidang", "kepala_skpd", "verifikator_bapperida", "verifikator_bpkad", "admin"];

/** Login pengembangan: pilih peran, SKPD, dan bidang tanpa kata sandi. */
export function DevLogin({ skpd, bidang, skpdAwal }: {
  skpd: { id: number; nama: string }[];
  bidang: { id: number; skpdId: number; nama: string }[];
  skpdAwal?: number;
}) {
  const [role, setRole] = useState<Role>("operator_skpd");
  const [skpdId, setSkpdId] = useState<number | undefined>(skpdAwal ?? skpd[0]?.id);
  const lingkup = LINGKUP_PERAN[role];
  const pilihanBidang = bidang.filter((b) => b.skpdId === skpdId);
  return (
    <form action="/auth/dev" method="post" className="mt-6 border-t border-dashed border-line pt-5">
      <p className="label">Login pengembangan</p>
      <p className="mb-3 text-xs text-muted">Aktif karena AUTH_DEV_LOGIN=true. Hanya untuk pengembangan dan server uji coba.</p>
      <div className="space-y-2">
        <select name="role" className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
          {PERAN.map((r) => <option key={r} value={r}>{PERAN_LABEL[r]}</option>)}
        </select>
        {lingkup !== "tidak" && (
          <select name="skpdId" className="input" value={skpdId} onChange={(e) => setSkpdId(Number(e.target.value))}>
            {skpd.map((s) => <option key={s.id} value={s.id}>{s.nama}</option>)}
          </select>
        )}
        {lingkup === "bidang" && (
          pilihanBidang.length ? (
            <select name="bidangId" className="input" key={skpdId}>
              {pilihanBidang.map((b) => <option key={b.id} value={b.id}>{b.nama}</option>)}
            </select>
          ) : <p className="rounded bg-warning-soft px-3 py-2 text-xs text-warning-ink">SKPD ini belum punya bidang. Admin menambahkannya di menu SKPD &amp; Bidang.</p>
        )}
        <button disabled={lingkup === "bidang" && !pilihanBidang.length} className="btn btn-outline w-full justify-center">Masuk (dev)</button>
      </div>
    </form>
  );
}
