"use client";

import { Lock, MessageSquareWarning, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Combobox } from "@/components/Combobox";
import { rupiah } from "@/lib/format";
import { BULAN, jumlahDari, PPN_PILIHAN, volumeDari, type Faktor } from "@/lib/praRkaHitung";
import { labelTahap } from "@/lib/tahap";
import type { RekeningPilihan } from "@/app/api/master/rekening/route";
import type { PraRkaView } from "@/lib/praRkaData";
import { RekeningGrup, RekeningKeterangan } from "./RekeningKeterangan";
import { PanelSaran, type SaranIndikator, type SaranRincian, type SaranTeks, TombolSaran, useSaranAi } from "./SaranAi";

export type Baris = {
  id?: string;
  kunci: string; // kunci React yang stabil untuk baris baru
  rekeningKode: string;
  rekeningUraian: string;
  kelompok: string;
  subKelompok: string;
  uraian: string;
  spesifikasi: string;
  koefisien: Faktor[];
  harga: number;
  ppnPersen: number;
};

export type Isian = {
  sumberDana: { kode: string; uraian: string } | null;
  lokasi: string;
  waktuMulai: number;
  waktuSelesai: number;
  kelompokSasaran: string;
  alokasiSebelum: number | null;
  alokasiBerikut: number | null;
  capaianTolokUkur: string;
  capaianTarget: string;
  keluaranTarget: number | null;
  hasilTolokUkur: string;
  hasilTarget: string;
  keterangan: string;
  penandatanganNip: string;
  rincian: Baris[];
};

export type Catatan = { id: string; target: string; isi: string; tahap: string; versi: number };

let urut = 0;
export const kunciBaru = () => `baru-${++urut}`;

export function isianAwal(d: PraRkaView): Isian {
  return {
    sumberDana: d.sumberDanaKode ? { kode: d.sumberDanaKode, uraian: d.sumberDanaUraian ?? "" } : null,
    lokasi: d.lokasi ?? "", waktuMulai: d.waktuMulai ?? 1, waktuSelesai: d.waktuSelesai ?? 12,
    kelompokSasaran: d.kelompokSasaran ?? "", alokasiSebelum: d.alokasiSebelum, alokasiBerikut: d.alokasiBerikut,
    capaianTolokUkur: d.capaianTolokUkur ?? "", capaianTarget: d.capaianTarget ?? "",
    keluaranTarget: d.keluaranTarget, hasilTolokUkur: d.hasilTolokUkur ?? "", hasilTarget: d.hasilTarget ?? "",
    keterangan: d.keterangan ?? "", penandatanganNip: d.penandatanganNip ?? "",
    rincian: d.rincian.map((r) => ({
      id: r.id, kunci: r.id, rekeningKode: r.rekeningKode, rekeningUraian: r.rekeningUraian,
      kelompok: r.kelompok ?? "", subKelompok: r.subKelompok ?? "", uraian: r.uraian, spesifikasi: r.spesifikasi ?? "",
      koefisien: r.koefisien, harga: r.harga, ppnPersen: r.ppnPersen,
    })),
  };
}

export function totalIsian(isian: Isian) {
  return isian.rincian.reduce((s, b) => s + jumlahDari(volumeDari(b.koefisien), b.harga, b.ppnPersen), 0);
}

/** Catatan pemeriksa yang tertaut ke satu bagian; ditampilkan merah di bagian tersebut. */
function CatatanTampil({ daftar }: { daftar: Catatan[] }) {
  if (!daftar.length) return null;
  return (
    <div className="mt-2 space-y-1">
      {daftar.map((c) => (
        <p key={c.id} className="flex gap-1.5 rounded bg-danger-soft px-2.5 py-1.5 text-xs text-danger-ink">
          <MessageSquareWarning size={13} className="mt-0.5 shrink-0" />
          <span><b>{labelTahap(c.tahap)} (v{c.versi}):</b> {c.isi}</span>
        </p>
      ))}
    </div>
  );
}

type SetCatatan = (f: (c: Record<string, string>) => Record<string, string>) => void;

/** Tombol untuk mulai menulis catatan revisi pada satu bagian (pemeriksa). */
function TambahCatatan({ target, catatanBaru, setCatatanBaru }: { target: string; catatanBaru: Record<string, string>; setCatatanBaru: SetCatatan }) {
  if (target in catatanBaru) return null;
  return (
    <button type="button" onClick={() => setCatatanBaru((c) => ({ ...c, [target]: "" }))} className="btn btn-outline btn-sm !px-2" title="Beri catatan revisi">
      <MessageSquareWarning size={14} /> <span className="text-xs">Catatan</span>
    </button>
  );
}

/** Kotak isian catatan revisi yang sedang ditulis pemeriksa. */
function KotakCatatan({ target, catatanBaru, setCatatanBaru }: { target: string; catatanBaru: Record<string, string>; setCatatanBaru: SetCatatan }) {
  if (!(target in catatanBaru)) return null;
  return (
    <div className="mt-2 flex gap-2">
      <textarea
        value={catatanBaru[target]}
        onChange={(e) => setCatatanBaru((c) => ({ ...c, [target]: e.target.value }))}
        rows={2} className="input border-danger text-xs" placeholder="Catatan revisi untuk bagian ini"
      />
      <button type="button" className="btn btn-outline btn-sm !px-2" title="Batalkan catatan"
        onClick={() => setCatatanBaru((c) => { const n = { ...c }; delete n[target]; return n; })}>
        <X size={14} />
      </button>
    </div>
  );
}

/** Konteks isian untuk saran AI: hanya teks & kode, tanpa harga/alokasi (D51). */
function konteksSaran(isian: Isian, kecuali?: string) {
  return {
    isian: {
      sumberDanaKode: isian.sumberDana?.kode, lokasi: isian.lokasi, waktuMulai: isian.waktuMulai, waktuSelesai: isian.waktuSelesai,
      kelompokSasaran: isian.kelompokSasaran, capaianTolokUkur: isian.capaianTolokUkur, capaianTarget: isian.capaianTarget,
      keluaranTarget: isian.keluaranTarget, hasilTolokUkur: isian.hasilTolokUkur, hasilTarget: isian.hasilTarget, keterangan: isian.keterangan,
    },
    rincian: isian.rincian.filter((b) => b.kunci !== kecuali).map((b) => ({ rekeningKode: b.rekeningKode, kelompok: b.kelompok, uraian: b.uraian })),
  };
}

/** Kolom teks dengan label dan tombol Saran AI; saran dipilih dari panel di bawah input. */
function KolomTeks({ praId, kolom, label, ai, isian, terapkan, children }: {
  praId: string; kolom: string; label: React.ReactNode; ai: boolean; isian: Isian;
  terapkan: (teks: string) => void; children: React.ReactNode;
}) {
  const s = useSaranAi<SaranTeks>(praId, kolom, () => konteksSaran(isian));
  return (
    <>
      <div className="flex items-end justify-between gap-2">
        <label className="label">{label}</label>
        {ai && <span className="mb-1.5"><TombolSaran sibuk={s.sibuk} onClick={s.minta} /></span>}
      </div>
      {children}
      <PanelSaran saran={s.saran} galat={s.galat} tutup={s.tutup} pilih={(x) => terapkan(x.teks)} tampil={(x) => x.teks} />
    </>
  );
}

/** Baris capaian program / hasil: tolok ukur dan target diusulkan berpasangan. */
function BarisIndikator({ praId, kolom, judul, ai, isian, ro, tolokUkur, target, setTolokUkur, setTarget, contohTarget }: {
  praId: string; kolom: "capaian" | "hasil"; judul: string; ai: boolean; isian: Isian; ro: boolean;
  tolokUkur: string; target: string; setTolokUkur: (v: string) => void; setTarget: (v: string) => void; contohTarget: string;
}) {
  const s = useSaranAi<SaranIndikator>(praId, kolom, () => konteksSaran(isian));
  const k = kolom === "capaian" ? "capaian" : "hasil";
  return (
    <tr>
      <td className="font-semibold text-heading">
        <div className="flex flex-col items-start gap-1.5">{judul}{ai && <TombolSaran sibuk={s.sibuk} onClick={s.minta} />}</div>
      </td>
      <td data-kolom={`${k}TolokUkur`}>
        <input className="input" disabled={ro} value={tolokUkur} onChange={(e) => setTolokUkur(e.target.value)} placeholder="Input manual (Renstra/Renja)" />
        <PanelSaran saran={s.saran} galat={s.galat} tutup={s.tutup} pilih={(x) => { setTolokUkur(x.tolokUkur); setTarget(x.target); }}
          tampil={(x) => <><span className="text-heading">{x.tolokUkur}</span> <span className="ml-1 whitespace-nowrap rounded bg-page px-1.5 font-semibold">{x.target}</span></>} />
      </td>
      <td data-kolom={`${k}Target`}><input className="input" disabled={ro} value={target} onChange={(e) => setTarget(e.target.value)} placeholder={contohTarget} /></td>
    </tr>
  );
}

/** Pembungkus isian teks satu baris rincian: tombol saran di kanan, panel di bawah. */
function SaranBaris({ praId, ai, isian, b, ubahBaris, children }: {
  praId: string; ai: boolean; isian: Isian; b: Baris; ubahBaris: (kunci: string, f: (b: Baris) => Baris) => void; children: React.ReactNode;
}) {
  const s = useSaranAi<SaranRincian>(praId, "rincian", () => ({
    ...konteksSaran(isian, b.kunci),
    baris: { rekeningKode: b.rekeningKode, kelompok: b.kelompok, uraian: b.uraian, spesifikasi: b.spesifikasi, satuan: b.koefisien.map((f) => f.satuan) },
  }));
  if (!ai) return <div className="space-y-1.5">{children}</div>;
  return (
    <>
      <div className="flex items-start gap-1.5">
        <div className="min-w-0 flex-1 space-y-1.5">{children}</div>
        <TombolSaran kecil sibuk={s.sibuk} onClick={s.minta} />
      </div>
      <PanelSaran saran={s.saran} galat={s.galat} tutup={s.tutup}
        pilih={(x) => ubahBaris(b.kunci, (y) => ({
          ...y, kelompok: x.kelompok || y.kelompok, uraian: x.uraian, spesifikasi: x.spesifikasi,
          koefisien: x.satuan.map((sat, i) => ({ volume: y.koefisien[i]?.volume ?? 1, satuan: sat })),
        }))}
        tampil={(x) => (
          <span className="block">
            {x.kelompok && <span className="text-muted">[{x.kelompok}] </span>}<span className="font-semibold text-heading">{x.uraian}</span>
            {x.spesifikasi && <span className="block text-muted">{x.spesifikasi}</span>}
            <span className="block text-primary">Satuan: {x.satuan.join(" × ")}</span>
          </span>
        )} />
    </>
  );
}

export function PraRkaForm({ data, isian, setIsian, bisaEdit, bisaPeriksa, catatan, catatanBaru, setCatatanBaru, saranAi = false }: {
  saranAi?: boolean;
  data: PraRkaView;
  isian: Isian;
  setIsian: (f: (i: Isian) => Isian) => void;
  bisaEdit: boolean;
  bisaPeriksa: boolean;
  catatan: Catatan[];
  catatanBaru: Record<string, string>;
  setCatatanBaru: (f: (c: Record<string, string>) => Record<string, string>) => void;
}) {
  const ro = !bisaEdit;
  const ai = saranAi && !ro;
  const set = <K extends keyof Isian>(k: K, v: Isian[K]) => setIsian((i) => ({ ...i, [k]: v }));
  const catatanDi = (t: string) => catatan.filter((c) => c.target === t);
  const total = totalIsian(isian);

  // baris dikelompokkan per rekening (urutan kemunculan pertama)
  const grup = useMemo(() => {
    const g: { kode: string; uraian: string; baris: Baris[] }[] = [];
    for (const b of isian.rincian) {
      let x = g.find((y) => y.kode === b.rekeningKode);
      if (!x) g.push((x = { kode: b.rekeningKode, uraian: b.rekeningUraian, baris: [] }));
      x.baris.push(b);
    }
    return g;
  }, [isian.rincian]);

  const ubahBaris = (kunci: string, f: (b: Baris) => Baris) =>
    setIsian((i) => ({ ...i, rincian: i.rincian.map((b) => (b.kunci === kunci ? f(b) : b)) }));
  const tambahBaris = (kode: string, uraian: string) =>
    setIsian((i) => {
      const baru: Baris = { kunci: kunciBaru(), rekeningKode: kode, rekeningUraian: uraian, kelompok: "", subKelompok: "",
        uraian: "", spesifikasi: "", koefisien: [{ volume: 1, satuan: "" }], harga: 0, ppnPersen: 0 };
      const akhir = i.rincian.map((b) => b.rekeningKode).lastIndexOf(kode);
      const r = [...i.rincian];
      r.splice(akhir === -1 ? r.length : akhir + 1, 0, baru);
      return { ...i, rincian: r };
    });
  const hapusBaris = (kunci: string) => setIsian((i) => ({ ...i, rincian: i.rincian.filter((b) => b.kunci !== kunci) }));

  const cat = { bisaPeriksa, catatanBaru, setCatatanBaru, catatanDi };

  return (
    <>
      <Bagian judul="Identitas sub kegiatan" target="header" {...cat}>
        <div className="grid gap-x-6 gap-y-4 lg:grid-cols-2">
          <div className="lg:col-span-2">
            <p className="label flex items-center gap-1"><Lock size={12} /> Klasifikasi (Kepmendagri)</p>
            <table className="tbl text-sm">
              <tbody>
                {data.hierarki.map((h) => (
                  <tr key={h.label}>
                    <td className="!py-1.5 w-44 text-muted">{h.label}</td>
                    <td className="!py-1.5 w-44 font-mono text-xs">{h.kode}</td>
                    <td className="!py-1.5 text-heading">{h.uraian}</td>
                  </tr>
                ))}
                <tr>
                  <td className="!py-1.5 text-muted">Organisasi</td>
                  <td className="!py-1.5 font-mono text-xs">{data.skpd.kode}</td>
                  <td className="!py-1.5 text-heading">{data.skpd.nama}{data.skpd.kodeDummy && <span className="ml-2 text-xs text-warning-ink">(kode dummy)</span>}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div data-kolom="sumberDana" data-buka>
            <label className="label">Sumber pendanaan</label>
            <Combobox endpoint="/api/master/sumber-dana" value={isian.sumberDana} placeholder="Pilih sumber pendanaan…"
              disabled={ro} onSelect={(s) => set("sumberDana", { kode: s.kode, uraian: s.uraian })} />
          </div>
          <div data-kolom="lokasi">
            <KolomTeks praId={data.id} kolom="lokasi" ai={ai} isian={isian} terapkan={(v) => set("lokasi", v)}
              label={<>Lokasi <span className="normal-case text-muted">(input manual)</span></>}>
              <input className="input" disabled={ro} value={isian.lokasi} onChange={(e) => set("lokasi", e.target.value)}
                placeholder="mis. Kab. Tulang Bawang, Semua Kecamatan, Semua Kelurahan" />
            </KolomTeks>
          </div>
          <div data-kolom="waktu">
            <label className="label">Waktu pelaksanaan</label>
            <div className="flex items-center gap-2">
              <select className="input" disabled={ro} value={isian.waktuMulai} onChange={(e) => set("waktuMulai", Number(e.target.value))}>
                {BULAN.map((b, i) => <option key={b} value={i + 1}>{b}</option>)}
              </select>
              <span className="text-muted">s.d.</span>
              <select className="input" disabled={ro} value={isian.waktuSelesai} onChange={(e) => set("waktuSelesai", Number(e.target.value))}>
                {BULAN.map((b, i) => <option key={b} value={i + 1}>{b}</option>)}
              </select>
            </div>
          </div>
          <div data-kolom="kelompokSasaran">
            <KolomTeks praId={data.id} kolom="kelompokSasaran" ai={ai} isian={isian} terapkan={(v) => set("kelompokSasaran", v)}
              label={<>Kelompok sasaran <span className="normal-case text-muted">(input manual)</span></>}>
              <input className="input" disabled={ro} value={isian.kelompokSasaran} onChange={(e) => set("kelompokSasaran", e.target.value)} />
            </KolomTeks>
          </div>
          <div data-kolom="alokasiSebelum">
            <label className="label">Alokasi {data.tahun - 1} <span className="normal-case text-muted">(input manual)</span></label>
            <AngkaInput disabled={ro} value={isian.alokasiSebelum} onChange={(v) => set("alokasiSebelum", v)} />
          </div>
          <div>
            <label className="label">Alokasi {data.tahun} (otomatis)</label>
            <p className="input bg-page font-semibold">{rupiah(total)}</p>
          </div>
          <div data-kolom="alokasiBerikut">
            <label className="label">Prakiraan maju {data.tahun + 1} <span className="normal-case text-muted">(input manual)</span></label>
            <AngkaInput disabled={ro} value={isian.alokasiBerikut} onChange={(v) => set("alokasiBerikut", v)} />
          </div>
          {/* D44: penanda tangan RKA = Kepala SKPD yang menyetujui (tanda tangannya sendiri); tidak dipilih operator */}
        </div>
      </Bagian>

      <Bagian judul="Indikator dan tolok ukur kinerja" target="indikator" {...cat}>
        <table className="tbl">
          <thead><tr><th className="w-40">Indikator</th><th>Tolok ukur kinerja</th><th className="w-64">Target kinerja</th></tr></thead>
          <tbody>
            <BarisIndikator praId={data.id} kolom="capaian" judul="Capaian program" ai={ai} isian={isian} ro={ro} contohTarget="mis. 100 Persen"
              tolokUkur={isian.capaianTolokUkur} target={isian.capaianTarget}
              setTolokUkur={(v) => set("capaianTolokUkur", v)} setTarget={(v) => set("capaianTarget", v)} />
            <tr>
              <td className="font-semibold text-heading">Masukan</td>
              <td className="text-muted">Dana yang dibutuhkan</td>
              <td className="font-semibold">{rupiah(total)}</td>
            </tr>
            <tr>
              <td className="font-semibold text-heading">Keluaran</td>
              <td><span className="flex items-start gap-1.5"><Lock size={13} className="mt-1 shrink-0 text-muted" />{data.keluaranTolokUkur}</span></td>
              <td data-kolom="keluaranTarget">
                <div className="flex items-center gap-2">
                  <AngkaInput disabled={ro} value={isian.keluaranTarget} onChange={(v) => set("keluaranTarget", v)} desimal />
                  <span className="flex items-center gap-1 whitespace-nowrap text-sm text-heading"><Lock size={12} className="text-muted" />{data.keluaranSatuan}</span>
                </div>
              </td>
            </tr>
            <BarisIndikator praId={data.id} kolom="hasil" judul="Hasil" ai={ai} isian={isian} ro={ro} contohTarget="mis. 90 Persen"
              tolokUkur={isian.hasilTolokUkur} target={isian.hasilTarget}
              setTolokUkur={(v) => set("hasilTolokUkur", v)} setTarget={(v) => set("hasilTarget", v)} />
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted">Tolok ukur & satuan keluaran dikunci sesuai Kepmendagri; capaian program dan hasil diinput manual sampai data Renstra/Renja tersedia.</p>
      </Bagian>

      <section className="card mb-6" data-kolom="rincian" data-tip="Rincian belanja">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-base font-semibold">Rincian anggaran belanja</h2>
          {!ro && (
            <div className="w-full max-w-md" data-kolom="tambahRekening" data-buka data-tip="Pilih kode rekening di sini">
              <Combobox<RekeningPilihan> endpoint="/api/master/rekening" cariAi={ai ? "/api/master/rekening/makna" : undefined} value={null} placeholder="+ Tambah kode rekening belanja…"
                onSelect={(r) => tambahBaris(r.kode, r.uraian)} rataKanan
                grup={(r) => ({ kode: r.grup.kode, label: <RekeningGrup r={r} /> })}
                detail={(r) => <RekeningKeterangan r={r} />} />
            </div>
          )}
        </header>
        {grup.length === 0 ? (
          <p className="px-5 py-8 text-center text-muted">Belum ada rincian. Pilih kode rekening belanja untuk mulai menambah item.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl text-sm">
              <thead>
                <tr><th className="min-w-[280px]">Uraian / spesifikasi</th><th className="min-w-[230px]">Koefisien</th><th className="w-44">Harga (Rp)</th><th className="w-24">PPN</th><th className="w-36 text-right">Jumlah (Rp)</th><th className="w-10" /></tr>
              </thead>
              <tbody>
                {grup.map((g) => (
                  <RekeningBlok key={g.kode} g={g} ro={ro} praId={data.id} ai={ai} isian={isian} bisaPeriksa={bisaPeriksa} catatanDi={catatanDi}
                    catatanBaru={catatanBaru} setCatatanBaru={setCatatanBaru}
                    ubahBaris={ubahBaris} hapusBaris={hapusBaris} tambahBaris={tambahBaris} />
                ))}
                <tr className="bg-page">
                  <td colSpan={4} className="text-right font-semibold text-heading">Jumlah anggaran sub kegiatan</td>
                  <td className="text-right font-bold text-heading">{rupiah(total)}</td><td />
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <p className="px-5 py-3 text-xs text-muted">
          Kode rekening dipilih dari Kepmendagri. Uraian, spesifikasi, satuan, dan harga item diinput manual sampai Standar Satuan Harga (SSH) tersedia;
          jumlah = koefisien × harga × (1 + PPN) dihitung otomatis. SSH Tulang Bawang belum termasuk PPN.
        </p>
      </section>

      <Bagian judul="Keterangan" target="umum" {...cat}>
        <KolomTeks praId={data.id} kolom="keterangan" ai={ai} isian={isian} terapkan={(v) => set("keterangan", v)}
          label={<span className="normal-case text-muted">Catatan untuk pemeriksa (opsional)</span>}>
          <textarea data-kolom="keterangan" className="input" rows={3} disabled={ro} value={isian.keterangan} onChange={(e) => set("keterangan", e.target.value)} />
        </KolomTeks>
      </Bagian>
    </>
  );
}

type CatatanProps = {
  bisaPeriksa: boolean;
  catatanBaru: Record<string, string>;
  setCatatanBaru: (f: (c: Record<string, string>) => Record<string, string>) => void;
  catatanDi: (t: string) => Catatan[];
};

/** Kartu satu bagian form; pemeriksa dapat menautkan catatan revisi ke bagian ini. */
function Bagian({ judul, target, children, bisaPeriksa, catatanBaru, setCatatanBaru, catatanDi }: CatatanProps & {
  judul: string;
  target: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card mb-6" data-kolom={target} data-tip={judul}>
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 className="text-base font-semibold">{judul}</h2>
        {bisaPeriksa && <TambahCatatan target={target} catatanBaru={catatanBaru} setCatatanBaru={setCatatanBaru} />}
      </header>
      <div className="p-5">
        {children}
        <CatatanTampil daftar={catatanDi(target)} />
        {bisaPeriksa && <KotakCatatan target={target} catatanBaru={catatanBaru} setCatatanBaru={setCatatanBaru} />}
      </div>
    </section>
  );
}

function RekeningBlok({ g, ro, praId, ai, isian, bisaPeriksa, catatanDi, catatanBaru, setCatatanBaru, ubahBaris, hapusBaris, tambahBaris }: {
  g: { kode: string; uraian: string; baris: Baris[] };
  ro: boolean;
  praId: string;
  ai: boolean;
  isian: Isian;
  bisaPeriksa: boolean;
  catatanDi: (t: string) => Catatan[];
  catatanBaru: Record<string, string>;
  setCatatanBaru: SetCatatan;
  ubahBaris: (kunci: string, f: (b: Baris) => Baris) => void;
  hapusBaris: (kunci: string) => void;
  tambahBaris: (kode: string, uraian: string) => void;
}) {
  const sub = g.baris.reduce((s, b) => s + jumlahDari(volumeDari(b.koefisien), b.harga, b.ppnPersen), 0);
  return (
    <>
      <tr className="bg-primary-soft/40" data-kolom={`rekening:${g.kode}`} data-tip={`Rekening ${g.kode}`}>
        <td colSpan={4} className="!py-2">
          <span className="font-mono text-xs">{g.kode}</span> <span className="font-semibold text-heading">{g.uraian}</span>
        </td>
        <td className="!py-2 text-right font-semibold text-heading">{rupiah(sub)}</td>
        <td className="!py-2">
          {!ro && (
            <button type="button" className="btn btn-outline btn-sm !px-2" title="Tambah item pada rekening ini" onClick={() => tambahBaris(g.kode, g.uraian)}>
              <Plus size={14} />
            </button>
          )}
        </td>
      </tr>
      {g.baris.map((b) => {
        const target = b.id ? `rincian:${b.id}` : "";
        const kol = (k: string) => (target ? `${target}:${k}` : undefined);
        const jumlah = jumlahDari(volumeDari(b.koefisien), b.harga, b.ppnPersen);
        return (
          <tr key={b.kunci} data-kolom={target || undefined}>
            <td>
              <SaranBaris praId={praId} ai={ai} isian={isian} b={b} ubahBaris={ubahBaris}>
                <div className="grid grid-cols-2 gap-1.5">
                  <input className="input !py-1 text-xs" disabled={ro} value={b.kelompok} placeholder="[#] Kelompok/paket (opsional)"
                    onChange={(e) => ubahBaris(b.kunci, (x) => ({ ...x, kelompok: e.target.value }))} />
                  <input className="input !py-1 text-xs" disabled={ro} value={b.subKelompok} placeholder="[-] Sub kelompok (opsional)"
                    onChange={(e) => ubahBaris(b.kunci, (x) => ({ ...x, subKelompok: e.target.value }))} />
                </div>
                <input data-kolom={kol("uraian")} className="input !py-1" disabled={ro} value={b.uraian} placeholder="Uraian item (input manual)"
                  onChange={(e) => ubahBaris(b.kunci, (x) => ({ ...x, uraian: e.target.value }))} />
                <input data-kolom={kol("spesifikasi")} className="input !py-1 text-xs" disabled={ro} value={b.spesifikasi} placeholder="Spesifikasi"
                  onChange={(e) => ubahBaris(b.kunci, (x) => ({ ...x, spesifikasi: e.target.value }))} />
              </SaranBaris>
              <div className="space-y-1.5">
                <CatatanTampil daftar={target ? catatanDi(target) : []} />
                {bisaPeriksa && target && (
                  <>
                    <div className="flex justify-end"><TambahCatatan target={target} catatanBaru={catatanBaru} setCatatanBaru={setCatatanBaru} /></div>
                    <KotakCatatan target={target} catatanBaru={catatanBaru} setCatatanBaru={setCatatanBaru} />
                  </>
                )}
              </div>
            </td>
            <td>
              <div className="space-y-1" data-kolom={kol("satuan")} data-tip={ro ? undefined : "Periksa satuan di sini"}>
                {b.koefisien.map((f, i) => (
                  <div key={i} className="flex items-center gap-1">
                    {i > 0 && <span className="text-xs text-muted">×</span>}
                    <AngkaInput disabled={ro} value={f.volume} desimal className="!w-20 !py-1"
                      onChange={(v) => ubahBaris(b.kunci, (x) => ({ ...x, koefisien: x.koefisien.map((y, j) => (j === i ? { ...y, volume: v ?? 0 } : y)) }))} />
                    <input data-fokus={i === 0 || undefined} className="input !w-24 !py-1 text-xs" disabled={ro} value={f.satuan} placeholder="satuan"
                      onChange={(e) => ubahBaris(b.kunci, (x) => ({ ...x, koefisien: x.koefisien.map((y, j) => (j === i ? { ...y, satuan: e.target.value } : y)) }))} />
                    {!ro && b.koefisien.length > 1 && (
                      <button type="button" className="text-muted hover:text-danger-ink" title="Hapus faktor"
                        onClick={() => ubahBaris(b.kunci, (x) => ({ ...x, koefisien: x.koefisien.filter((_, j) => j !== i) }))}><X size={13} /></button>
                    )}
                  </div>
                ))}
                {!ro && b.koefisien.length < 4 && (
                  <button type="button" className="text-xs font-semibold text-primary"
                    onClick={() => ubahBaris(b.kunci, (x) => ({ ...x, koefisien: [...x.koefisien, { volume: 1, satuan: "" }] }))}>
                    + faktor (mis. Orang × Bulan)
                  </button>
                )}
              </div>
            </td>
            <td data-kolom={kol("harga")}><AngkaInput disabled={ro} value={b.harga} className="!py-1" onChange={(v) => ubahBaris(b.kunci, (x) => ({ ...x, harga: v ?? 0 }))} /></td>
            <td data-kolom={kol("ppn")}>
              <select className="input !py-1" disabled={ro} value={b.ppnPersen} onChange={(e) => ubahBaris(b.kunci, (x) => ({ ...x, ppnPersen: Number(e.target.value) }))}>
                {PPN_PILIHAN.map((p) => <option key={p} value={p}>{p}%</option>)}
              </select>
            </td>
            <td className="text-right font-semibold text-heading">{rupiah(jumlah)}</td>
            <td>
              {!ro && (
                <button type="button" className="text-muted hover:text-danger-ink" title="Hapus item" onClick={() => hapusBaris(b.kunci)}>
                  <Trash2 size={15} />
                </button>
              )}
            </td>
          </tr>
        );
      })}
    </>
  );
}

/** Input angka gaya Indonesia (titik ribuan); desimal untuk volume/target. */
function AngkaInput({ value, onChange, disabled, desimal, className = "" }: {
  value: number | null;
  onChange: (v: number | null) => void;
  disabled?: boolean;
  desimal?: boolean;
  className?: string;
}) {
  const [teks, setTeks] = useState<string | null>(null);
  const tampil = teks ?? (value == null ? "" : new Intl.NumberFormat("id-ID", { maximumFractionDigits: desimal ? 4 : 0 }).format(value));
  return (
    <input
      inputMode={desimal ? "decimal" : "numeric"}
      disabled={disabled}
      className={`input text-right ${className}`}
      value={tampil}
      onFocus={() => setTeks(value == null ? "" : String(value).replace(".", ","))}
      onChange={(e) => {
        const t = e.target.value.replace(/[^\d,]/g, "");
        setTeks(t);
        const n = t === "" ? null : Number(t.replace(/\./g, "").replace(",", "."));
        onChange(n == null || Number.isNaN(n) ? null : desimal ? n : Math.round(n));
      }}
      onBlur={() => setTeks(null)}
    />
  );
}
