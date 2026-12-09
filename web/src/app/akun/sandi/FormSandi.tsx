"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";
import { InputSandi } from "@/components/InputSandi";
import { gantiSandi } from "./aksi";

export function FormSandi({ wajib }: { wajib: boolean }) {
  const [hasil, aksi, sibuk] = useActionState(gantiSandi, null);
  return (
    <form action={aksi} className="space-y-4">
      {hasil?.galat && <p className="rounded-md bg-danger-soft px-4 py-3 text-sm text-danger-ink" role="alert">{hasil.galat}</p>}
      <div>
        <label className="label" htmlFor="lama">{wajib ? "Kata sandi sementara" : "Kata sandi saat ini"}</label>
        <InputSandi id="lama" name="lama" autoComplete="current-password" required />
      </div>
      <div>
        <label className="label" htmlFor="baru">Kata sandi baru</label>
        <InputSandi id="baru" name="baru" autoComplete="new-password" required minLength={10} />
        <p className="mt-1 text-xs text-muted">Minimal 10 karakter, memuat huruf dan angka, dan tidak memuat NIP.</p>
      </div>
      <div>
        <label className="label" htmlFor="ulang">Ulangi kata sandi baru</label>
        <InputSandi id="ulang" name="ulang" autoComplete="new-password" required />
      </div>
      <button disabled={sibuk} className="btn btn-primary w-full justify-center py-2.5">
        {sibuk && <Loader2 size={16} className="animate-spin" />} Simpan kata sandi
      </button>
    </form>
  );
}
