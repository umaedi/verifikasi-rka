"use client";

import { CheckCircle2, CircleAlert, Loader2, LocateFixed, Play, Save, Send, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SignaturePad, type TandaTangan } from "@/components/SignaturePad";
import { Badge, Card, SeverityBadge } from "@/components/ui";
import { rupiah } from "@/lib/format";
import type { InfoPagu } from "@/lib/pagu";
import type { PracekView, PraRkaView } from "@/lib/praRkaData";
import { kolomTemuan, sorotKolom } from "@/lib/sorotKolom";
import { type Catatan, isianAwal, type Isian, PraRkaForm, totalIsian } from "./PraRkaForm";

function payload(i: Isian) {
  return {
    sumberDanaKode: i.sumberDana?.kode ?? null, lokasi: i.lokasi, waktuMulai: i.waktuMulai, waktuSelesai: i.waktuSelesai,
    kelompokSasaran: i.kelompokSasaran, alokasiSebelum: i.alokasiSebelum, alokasiBerikut: i.alokasiBerikut,
    capaianTolokUkur: i.capaianTolokUkur, capaianTarget: i.capaianTarget, keluaranTarget: i.keluaranTarget,
    hasilTolokUkur: i.hasilTolokUkur, hasilTarget: i.hasilTarget, keterangan: i.keterangan,
    penandatanganNip: i.penandatanganNip || null,
    rincian: i.rincian.map((b) => ({
      id: b.id, rekeningKode: b.rekeningKode, kelompok: b.kelompok, subKelompok: b.subKelompok, uraian: b.uraian,
      spesifikasi: b.spesifikasi, koefisien: b.koefisien, harga: b.harga, ppnPersen: b.ppnPersen,
    })),
  };
}

/** Pagu bidang & SKPD dengan total isian yang sedang diedit (belum tersimpan pun dihitung). */
function RingkasPagu({ pagu, total }: { pagu: InfoPagu; total: number }) {
  const baris = (label: string, nilai: number | null, pakaiLain: number) => {
    if (nilai == null) return <p className="text-xs text-warning-ink">{label}: belum ditetapkan</p>;
    const sisa = nilai - pakaiLain - total;
    return (
      <div className="text-xs">
        <div className="flex justify-between gap-2"><span className="text-muted">{label}</span><span className="font-semibold text-heading">{rupiah(nilai)}</span></div>
        <div className="flex justify-between gap-2"><span className="text-muted">PRA-RKA lain</span><span>{rupiah(pakaiLain)}</span></div>
        <div className={`flex justify-between gap-2 font-semibold ${sisa < 0 ? "text-danger-ink" : "text-success-ink"}`}>
          <span>{sisa < 0 ? "Melebihi pagu" : "Sisa setelah PRA-RKA ini"}</span><span>{rupiah(Math.abs(sisa))}</span>
        </div>
      </div>
    );
  };
  return (
    <div className="mt-3 space-y-2 border-t border-line pt-3">
      {pagu.bidangNama && baris(`Pagu ${pagu.bidangNama}`, pagu.paguBidang, pagu.terpakaiBidangLain)}
      {baris("Pagu SKPD", pagu.paguSkpd, pagu.terpakaiSkpdLain)}
    </div>
  );
}

export function PraRkaHalaman({ data, bisaEdit, bisaPeriksa, tahap, pegawai, catatan, penandaPemeriksa, pagu }: {
  data: PraRkaView;
  bisaEdit: boolean;
  bisaPeriksa: boolean;
  tahap: string | null;
  pegawai: { nip: string; namaLengkap: string; jabatan: string | null }[];
  catatan: Catatan[];
  penandaPemeriksa: { nama: string; nip: string | null; jabatan: string | null } | null;
  pagu: InfoPagu;
}) {
  const router = useRouter();
  const [isian, setIsianRaw] = useState<Isian>(() => isianAwal(data));
  const [ubah, setUbah] = useState(false);
  const [catatanBaru, setCatatanBaru] = useState<Record<string, string>>({});
  const [catatanUmum, setCatatanUmum] = useState("");
  const [sibuk, setSibuk] = useState<string | null>(null);
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const [pracekStatus, setPracekStatus] = useState(data.pracekStatus);
  const [pracek, setPracek] = useState<PracekView | null>(data.pracek);
  const [ttd, setTtd] = useState<TandaTangan | null>(null);

  const setIsian = (f: (i: Isian) => Isian) => { setIsianRaw(f); setUbah(true); };

  // tunggu hasil pra-cek dari worker
  useEffect(() => {
    if (pracekStatus !== "ANTRE" && pracekStatus !== "PROSES") return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/pra-rka/${data.id}/pracek`, { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      setPracekStatus(d.pracekStatus);
      setPracek(d.pracek);
    }, 1200);
    return () => clearInterval(t);
  }, [pracekStatus, data.id]);

  async function panggil(nama: string, url: string, init: RequestInit) {
    setSibuk(nama);
    setPesan(null);
    const res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
    const body = await res.json().catch(() => ({ message: `Server mengembalikan HTTP ${res.status}.` }));
    setSibuk(null);
    if (!res.ok) setPesan({ ok: false, teks: body.message });
    return res.ok ? body : null;
  }

  async function simpan() {
    const r = await panggil("simpan", `/api/pra-rka/${data.id}`, { method: "PUT", body: JSON.stringify(payload(isian)) });
    if (r) {
      setUbah(false);
      setPracekStatus("BELUM");
      setPracek(null);
      setPesan({ ok: true, teks: "Tersimpan. Jalankan pra-cek sebelum mengajukan." });
      router.refresh(); // id baris baru dari server agar catatan per baris dapat ditautkan
    }
    return r;
  }

  async function jalankanPracek() {
    if (ubah && !(await simpan())) return;
    if (await panggil("pracek", `/api/pra-rka/${data.id}/pracek`, { method: "POST" })) setPracekStatus("ANTRE");
  }

  async function aksi(nama: "ajukan" | "setujui" | "kembalikan") {
    const catatanBaris = Object.entries(catatanBaru).filter(([, v]) => v.trim()).map(([target, isi]) => ({ target, isi }));
    const r = await panggil(nama, `/api/pra-rka/${data.id}/aksi`, {
      method: "POST",
      body: JSON.stringify({ aksi: nama, catatan: catatanUmum, catatanBaris, ...(nama !== "kembalikan" && ttd ? { tandaTangan: ttd } : {}) }),
    });
    if (r) {
      setCatatanBaru({});
      setCatatanUmum("");
      router.refresh();
    }
  }

  const e = pracek?.jumlah.E ?? 0;
  const siapAjukan = bisaEdit && !ubah && pracekStatus === "SELESAI" && e === 0 && isian.rincian.length > 0;
  const kepala = pegawai.find((p) => p.nip === data.penandatanganNip) ?? null;
  const bisaAjukan = siapAjukan && !!kepala && !!ttd;

  return (
    <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="order-2 min-w-0 2xl:order-1">
        <PraRkaForm data={data} isian={isian} setIsian={setIsian} bisaEdit={bisaEdit} bisaPeriksa={bisaPeriksa}
          pegawai={pegawai} catatan={catatan} catatanBaru={catatanBaru} setCatatanBaru={setCatatanBaru} />
      </div>

      <aside className="order-1 grid gap-6 lg:grid-cols-2 2xl:order-2 2xl:sticky 2xl:top-6 2xl:block 2xl:space-y-6 2xl:self-start">
        <Card title="Ringkasan">
          <p className="text-xs text-muted">Total anggaran</p>
          <p className="text-2xl font-bold text-heading">{rupiah(totalIsian(isian))}</p>
          <p className="mt-1 text-xs text-muted">{isian.rincian.length} item belanja</p>
          <RingkasPagu pagu={pagu} total={totalIsian(isian)} />
          {ubah && <p className="mt-3 rounded bg-warning-soft px-3 py-2 text-xs text-warning-ink">Ada perubahan yang belum disimpan.</p>}
          {pesan && (
            <p className={`mt-3 rounded px-3 py-2 text-xs ${pesan.ok ? "bg-success-soft text-success-ink" : "bg-danger-soft text-danger-ink"}`}>{pesan.teks}</p>
          )}
          {bisaEdit && (
            <div className="mt-4 grid gap-2">
              <button onClick={simpan} disabled={!!sibuk || !ubah} className="btn btn-outline justify-center">
                {sibuk === "simpan" ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Simpan
              </button>
              <button onClick={jalankanPracek} disabled={!!sibuk || pracekStatus === "ANTRE" || pracekStatus === "PROSES"} className="btn btn-outline justify-center">
                {sibuk === "pracek" || pracekStatus === "ANTRE" || pracekStatus === "PROSES" ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Pra-cek
              </button>
              {siapAjukan && (
                kepala ? (
                  <div className="mt-2">
                    <p className="mb-1 text-xs text-muted">Tanda tangan Kepala SKPD</p>
                    <SignaturePad onChange={setTtd} disabled={!!sibuk} />
                    <p className="text-xs"><b className="text-heading">{kepala.namaLengkap}</b><br /><span className="text-muted">NIP {kepala.nip}{kepala.jabatan ? ` · ${kepala.jabatan}` : ""}</span></p>
                  </div>
                ) : (
                  <p className="rounded bg-warning-soft px-3 py-2 text-xs text-warning-ink">Pilih penandatangan (Kepala SKPD) di bagian Penandatangan lalu simpan sebelum mengajukan.</p>
                )
              )}
              <button onClick={() => aksi("ajukan")} disabled={!!sibuk || !bisaAjukan} className="btn btn-primary justify-center">
                {sibuk === "ajukan" ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Ajukan
              </button>
              {!siapAjukan && <p className="text-xs text-muted">Ajukan aktif setelah isian disimpan dan pra-cek bersih dari Error.</p>}
              {siapAjukan && kepala && !ttd && <p className="text-xs text-muted">Bubuhkan tanda tangan Kepala SKPD untuk mengaktifkan Ajukan.</p>}
            </div>
          )}
        </Card>

        <Card title="Pra-cek otomatis">
          {pracekStatus === "BELUM" && <p className="text-sm text-muted">Belum dijalankan untuk isian terakhir.</p>}
          {(pracekStatus === "ANTRE" || pracekStatus === "PROSES") && (
            <p className="flex items-center gap-2 text-sm text-info-ink"><Loader2 size={15} className="animate-spin" /> Menjalankan rule VR-01..VR-21…</p>
          )}
          {pracekStatus === "GAGAL" && <p className="text-sm text-danger-ink">Pra-cek gagal dijalankan; lihat log worker.</p>}
          {pracekStatus === "SELESAI" && pracek && (
            <>
              <p className={`mb-3 flex items-center gap-2 font-semibold ${e ? "text-danger-ink" : "text-success-ink"}`}>
                {e ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}
                {e ? `${e} Error harus diperbaiki` : "Tidak ada Error"} · {pracek.jumlah.W} Warning · {pracek.jumlah.I} Info
              </p>
              {pracek.temuan.length > 0 && <p className="-mt-2 mb-3 text-xs text-muted">Klik temuan untuk menuju kolom yang dimaksud.</p>}
              <ul className="max-h-96 space-y-2 overflow-y-auto">
                {pracek.temuan.map((t, i) => {
                  const kolom = kolomTemuan(t, data.rincian);
                  const isi = (
                    <>
                      <div className="mb-0.5 flex items-center gap-2">
                        <SeverityBadge s={t.severity} /><b className="text-heading">{t.rule_id}</b>
                        {kolom && <LocateFixed size={13} className="ml-auto text-muted group-hover:text-primary" aria-hidden />}
                      </div>
                      <p className="text-heading">{t.pesan}</p>
                      {t.baris && <p className="text-muted">{t.baris}</p>}
                    </>
                  );
                  return (
                    <li key={i}>
                      {kolom ? (
                        <button type="button" onClick={() => sorotKolom(kolom)} title="Tampilkan kolom yang dimaksud"
                          className="group w-full rounded-md border border-line px-3 py-2 text-left text-xs transition hover:border-primary hover:bg-primary-soft/40 focus-visible:outline-2 focus-visible:outline-primary">
                          {isi}
                        </button>
                      ) : (
                        <div className="rounded-md border border-line px-3 py-2 text-xs">{isi}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Card>

        {bisaPeriksa && (
          <Card title={`Pemeriksaan ${tahap}`}>
            <p className="mb-2 text-xs text-muted">
              Tambahkan catatan per bagian/baris lewat tombol <b>Catatan</b> di form, atau catatan umum di bawah.
              {Object.keys(catatanBaru).length > 0 && <> <Badge tone="danger">{Object.keys(catatanBaru).length} catatan bagian</Badge></>}
            </p>
            <textarea value={catatanUmum} onChange={(e) => setCatatanUmum(e.target.value)} rows={4} className="input mb-3" placeholder="Catatan umum (wajib bila dikembalikan tanpa catatan bagian)" />
            <p className="mb-1 text-xs text-muted">Tanda tangan persetujuan</p>
            <SignaturePad onChange={setTtd} disabled={!!sibuk} />
            {penandaPemeriksa && (
              <p className="mb-3 text-xs"><b className="text-heading">{penandaPemeriksa.nama}</b><br />
                <span className="text-muted">{penandaPemeriksa.nip ? `NIP ${penandaPemeriksa.nip}` : "Akun tanpa data pegawai"}{penandaPemeriksa.jabatan ? ` · ${penandaPemeriksa.jabatan}` : ""}</span></p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => aksi("kembalikan")} disabled={!!sibuk} className="btn btn-outline justify-center hover:!border-danger hover:!text-danger-ink">
                {sibuk === "kembalikan" ? <Loader2 size={16} className="animate-spin" /> : <Undo2 size={16} />} Kembalikan
              </button>
              <button onClick={() => aksi("setujui")} disabled={!!sibuk || !ttd} title={ttd ? undefined : "Tanda tangan dulu"} className="btn btn-primary justify-center">
                {sibuk === "setujui" ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Setujui
              </button>
            </div>
            {!ttd && <p className="mt-2 text-xs text-muted">Setujui aktif setelah tanda tangan dibubuhkan. Kembalikan tidak memerlukan tanda tangan.</p>}
          </Card>
        )}
      </aside>
    </div>
  );
}
