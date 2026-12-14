"use client";

import { Check, Copy, KeyRound, Loader2, Search } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import type { Role } from "@/generated/prisma/enums";
import { LINGKUP_PERAN, PERAN_KEPALA_SKPD, PERAN_LABEL } from "@/lib/peran";
import { cariPegawai, type HasilPengguna, resetSandi, simpanPengguna } from "./aksi";

const PERAN: Role[] = ["operator_skpd", "kepala_bidang", "kepala_skpd", "verifikator_bapperida", "verifikator_bpkad", "admin"];

export type DataPengguna = {
  id: string; nip: string | null; nama: string; jabatan: string | null; role: Role;
  skpdId: number | null; bidangId: number | null; aktif: boolean;
};

/** Kata sandi sementara: tampil sekali, untuk diberikan langsung ke pengguna. */
function SandiSementara({ hasil }: { hasil: HasilPengguna }) {
  const [tersalin, setTersalin] = useState(false);
  if (!hasil?.sandi) return null;
  return (
    <div className="rounded-md border border-success bg-success-soft px-4 py-3 text-sm text-success-ink" role="status">
      <p className="font-semibold">{hasil.ok}</p>
      <p className="mt-2 text-xs">Kata sandi sementara (hanya ditampilkan sekali; pengguna wajib menggantinya saat masuk):</p>
      <div className="mt-1 flex items-center gap-2">
        <code className="rounded bg-white px-3 py-1.5 font-mono text-base tracking-wider text-heading">{hasil.sandi}</code>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => { navigator.clipboard?.writeText(hasil.sandi!); setTersalin(true); }}>
          {tersalin ? <Check size={14} /> : <Copy size={14} />} {tersalin ? "Tersalin" : "Salin"}
        </button>
      </div>
    </div>
  );
}

/** mode "skpd": Kepala SKPD mengelola akun SKPD-nya (D54); SKPD dikunci ke `skpd[0]`, peran dibatasi. */
export function FormPengguna({ awal, skpd, bidang, diriSendiri, mode = "admin" }: {
  awal: DataPengguna | null;
  skpd: { id: number; nama: string; status?: string }[];
  bidang: { id: number; skpdId: number; nama: string; aktif: boolean }[];
  diriSendiri?: boolean;
  mode?: "admin" | "skpd";
}) {
  const modeSkpd = mode === "skpd";
  const dasar = modeSkpd ? "/pengguna-skpd" : "/admin/pengguna";
  const pilihanPeran = modeSkpd ? PERAN_KEPALA_SKPD : PERAN;
  const [hasil, aksi, sibuk] = useActionState(simpanPengguna, null);
  const [role, setRole] = useState<Role>(awal?.role && awal.role !== "none" ? awal.role : "operator_skpd");
  const [skpdId, setSkpdId] = useState<number | null>(modeSkpd ? skpd[0]?.id ?? null : awal?.skpdId ?? null);
  const [nama, setNama] = useState(awal?.nama ?? "");
  const [jabatan, setJabatan] = useState(awal?.jabatan ?? "");
  const [nip, setNip] = useState(awal?.nip ?? "");
  const [info, setInfo] = useState<string | null>(null);
  const [mencari, mulai] = useTransition();
  const butuh = LINGKUP_PERAN[role];
  const pilihanBidang = bidang.filter((b) => b.skpdId === skpdId && (b.aktif || b.id === awal?.bidangId));
  const selesaiBaru = !awal && hasil?.sandi;

  const ambilPegawai = () => mulai(async () => {
    const p = await cariPegawai(nip);
    if ("galat" in p && p.galat) { setInfo(p.galat); return; }
    if (!p.ada) { setInfo("NIP tidak ditemukan di SIAPTUBA; isi nama dan jabatan manual."); return; }
    setNama(p.namaLengkap);
    setJabatan(p.jabatan ?? "");
    if (p.skpdId && !modeSkpd) setSkpdId(p.skpdId);
    const lain = modeSkpd && p.skpdId && p.skpdId !== skpdId;
    setInfo(lain ? `Menurut SIAPTUBA, pegawai ini tercatat di ${p.skpdNama}; akun tidak dapat dibuat di SKPD Anda.`
      : `Diisi dari SIAPTUBA${p.skpdNama ? ` (unit: ${p.skpdNama}${p.skpdId || modeSkpd ? "" : " — pilih SKPD manual"})` : ""}.`
      + (p.punyaAkunSiaptuba ? " Akun akan ditautkan ke SIAPTUBA untuk notifikasi." : " Pegawai ini belum punya akun SIAPTUBA."));
  });

  if (selesaiBaru) {
    return (
      <div className="space-y-4">
        <SandiSementara hasil={hasil} />
        <div className="flex gap-2">
          <Link href={`${dasar}/${hasil.id}`} className="btn btn-outline">Lihat akun</Link>
          <Link href={dasar} className="btn btn-primary">Kembali ke daftar</Link>
        </div>
      </div>
    );
  }

  return (
    <form action={aksi} className="space-y-4">
      {awal && <input type="hidden" name="id" value={awal.id} />}
      {hasil?.galat && <p className="rounded-md bg-danger-soft px-4 py-3 text-sm text-danger-ink" role="alert">{hasil.galat}</p>}
      {hasil?.ok && !hasil.sandi && <p className="rounded-md bg-success-soft px-4 py-3 text-sm text-success-ink" role="status">{hasil.ok}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="label" htmlFor="nip">NIP (username)</label>
          <div className="flex gap-2">
            <input id="nip" name="nip" inputMode="numeric" required value={nip} onChange={(e) => setNip(e.target.value)} className="input font-mono" />
            <button type="button" onClick={ambilPegawai} disabled={mencari || nip.replace(/\D/g, "").length < 8} className="btn btn-outline shrink-0" title="Isi nama & jabatan dari data pegawai SIAPTUBA">
              {mencari ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />} Data pegawai
            </button>
          </div>
          {info && <p className="mt-1 text-xs text-muted">{info}</p>}
        </div>
        <div>
          <label className="label" htmlFor="nama">Nama lengkap (dengan gelar)</label>
          <input id="nama" name="nama" required value={nama} onChange={(e) => setNama(e.target.value)} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="jabatan">Jabatan</label>
          <input id="jabatan" name="jabatan" value={jabatan} onChange={(e) => setJabatan(e.target.value)} className="input" placeholder="mis. Kepala Bidang Aplikasi Informatika" />
          <p className="mt-1 text-xs text-muted">Dicetak di bawah tanda tangan.</p>
        </div>
        <div>
          <label className="label" htmlFor="role">Peran</label>
          <select id="role" name="role" value={role} disabled={diriSendiri} onChange={(e) => setRole(e.target.value as Role)} className="input">
            {pilihanPeran.map((r) => <option key={r} value={r}>{PERAN_LABEL[r]}</option>)}
          </select>
          {diriSendiri && <input type="hidden" name="role" value={role} />}
        </div>
        {butuh !== "tidak" && modeSkpd && (
          <div>
            <p className="label">SKPD</p>
            <p className="input bg-page">{skpd[0]?.nama}</p>
            <input type="hidden" name="skpdId" value={skpdId ?? ""} />
          </div>
        )}
        {butuh !== "tidak" && !modeSkpd && (
          <div>
            <label className="label" htmlFor="skpdId">SKPD</label>
            <select id="skpdId" name="skpdId" required value={skpdId ?? ""} onChange={(e) => setSkpdId(e.target.value ? Number(e.target.value) : null)} className="input">
              <option value="">— pilih SKPD —</option>
              {skpd.map((s) => <option key={s.id} value={s.id}>{s.nama}{s.status === "nonaktif" ? " (nonaktif)" : ""}</option>)}
            </select>
          </div>
        )}
        {butuh === "bidang" && (
          <div>
            <label className="label" htmlFor="bidangId">Bidang</label>
            <select id="bidangId" name="bidangId" required key={skpdId ?? 0} defaultValue={awal?.skpdId === skpdId ? awal?.bidangId ?? "" : ""} className="input">
              <option value="">— pilih bidang —</option>
              {pilihanBidang.map((b) => <option key={b.id} value={b.id}>{b.nama}{b.aktif ? "" : " (nonaktif)"}</option>)}
            </select>
            {skpdId && !pilihanBidang.length && (
              <p className="mt-1 text-xs text-warning-ink">SKPD ini belum punya bidang. <Link href={modeSkpd ? "/bidang" : `/admin/skpd?id=${skpdId}`} className="underline">Tambah bidang</Link>.</p>
            )}
          </div>
        )}
      </div>
      {awal && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="aktif" defaultChecked={awal.aktif} disabled={diriSendiri} className="h-4 w-4 accent-[var(--color-primary)]" />
          Akun aktif <span className="text-xs text-muted">(menonaktifkan langsung mengakhiri sesinya)</span>
          {diriSendiri && <input type="hidden" name="aktif" value="on" />}
        </label>
      )}
      <p className="text-xs text-muted">
        {LINGKUP_PERAN[role] === "bidang" ? `${PERAN_LABEL[role]} hanya melihat PRA-RKA bidangnya.`
          : role === "kepala_skpd" ? "Kepala SKPD melihat PRA-RKA seluruh bidang di SKPD-nya."
          : "Peran ini tidak terikat SKPD."}
      </p>
      <button disabled={sibuk} className="btn btn-primary">
        {sibuk && <Loader2 size={16} className="animate-spin" />} {awal ? "Simpan perubahan" : "Buat akun"}
      </button>
    </form>
  );
}

/** Tombol reset kata sandi (juga membuka akun yang terkunci). */
export function ResetSandi({ id }: { id: string }) {
  const [hasil, aksi, sibuk] = useActionState(resetSandi, null);
  return (
    <form action={aksi} className="space-y-3" onSubmit={(e) => { if (!confirm("Buat kata sandi sementara baru? Kata sandi lama dan semua sesi pengguna ini tidak berlaku lagi.")) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      {hasil?.galat && <p className="rounded-md bg-danger-soft px-4 py-3 text-sm text-danger-ink" role="alert">{hasil.galat}</p>}
      <SandiSementara hasil={hasil} />
      <button disabled={sibuk} className="btn btn-outline">
        {sibuk ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />} Reset kata sandi
      </button>
    </form>
  );
}
