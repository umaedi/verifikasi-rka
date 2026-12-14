"use client";

import { ArrowRight, Eye, EyeOff, IdCard, Loader2, Lock } from "lucide-react";
import { useState } from "react";

/** Form login NIP + kata sandi (dikirim biasa ke /auth/masuk; tetap berfungsi tanpa JavaScript). */
export function FormMasuk({ nipAwal, lanjut }: { nipAwal: string; lanjut?: string | null }) {
  const [tampil, setTampil] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const labelMata = tampil ? "Sembunyikan kata sandi" : "Tampilkan kata sandi";
  return (
    <form action="/auth/masuk" method="post" className="space-y-5" onSubmit={() => setSibuk(true)}>
      {lanjut && <input type="hidden" name="lanjut" value={lanjut} />}
      <div>
        <label className="label !text-[0.7rem] !tracking-wider text-muted" htmlFor="nip">NIP</label>
        <div className="relative">
          <IdCard size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" aria-hidden />
          <input
            id="nip" name="nip" inputMode="numeric" autoComplete="username" required maxLength={24}
            defaultValue={nipAwal} placeholder="18 digit NIP"
            className="input h-11 rounded-[10px] !pl-10 text-sm"
          />
        </div>
      </div>
      <div>
        <label className="label !text-[0.7rem] !tracking-wider text-muted" htmlFor="sandi">Kata sandi</label>
        <div className="relative">
          <Lock size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" aria-hidden />
          <input
            id="sandi" name="sandi" type={tampil ? "text" : "password"} autoComplete="current-password" required
            placeholder="••••••••••"
            className="input h-11 rounded-[10px] !pr-11 !pl-10 text-sm"
          />
          <button
            type="button" onClick={() => setTampil((t) => !t)}
            aria-label={labelMata} aria-pressed={tampil} aria-controls="sandi" title={labelMata}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[10px] text-muted hover:text-primary focus-visible:text-primary focus-visible:outline-2 focus-visible:outline-primary"
          >
            {tampil ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>
      </div>
      <p className="text-xs text-muted">Belum punya akun atau lupa kata sandi? Hubungi admin aplikasi di BPKAD.</p>
      <button
        disabled={sibuk}
        className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[10px] bg-primary text-sm font-semibold text-white transition hover:bg-primary-dark disabled:opacity-70"
      >
        {sibuk ? <Loader2 size={16} className="animate-spin" /> : null}
        Masuk {!sibuk && <ArrowRight size={16} />}
      </button>
    </form>
  );
}
