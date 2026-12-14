"use client";

import { CheckCircle2, CircleAlert, Loader2, LocateFixed, Play, Save, Send, Trash2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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

/** Pagu SKPD bila PRA-RKA ini diteruskan, dengan total isian yang sedang diedit (belum tersimpan pun dihitung). */
function RingkasPagu({ pagu, total }: { pagu: InfoPagu; total: number }) {
  if (pagu.paguSkpd == null) return <p className="mt-3 border-t border-line pt-3 text-xs text-warning-ink">Pagu SKPD belum ditetapkan BAPPERIDA.</p>;
  const sisa = pagu.paguSkpd - pagu.diteruskanLain - total;
  const r = (label: string, v: number, kelas = "") => (
    <div className={`flex justify-between gap-2 ${kelas}`}><span className={kelas ? "" : "text-muted"}>{label}</span><span>{rupiah(v)}</span></div>
  );
  return (
    <div className="mt-3 space-y-0.5 border-t border-line pt-3 text-xs">
      {r("Pagu SKPD", pagu.paguSkpd, "font-semibold text-heading")}
      {r("PRA-RKA lain sudah diteruskan", pagu.diteruskanLain)}
      {r("PRA-RKA lain dalam proses SKPD", pagu.prosesLain)}
      {r(sisa < 0 ? "Bila diteruskan: melebihi pagu" : "Sisa bila PRA-RKA ini diteruskan", Math.abs(sisa), `font-semibold ${sisa < 0 ? "text-danger-ink" : "text-success-ink"}`)}
    </div>
  );
}

export function PraRkaHalaman({ data, bisaEdit, bisaAjukan, ajukanKabid = false, bisaHapus, bisaPeriksa, tahap, catatan, penandaPemeriksa, pagu, saranAi = false }: {
  data: PraRkaView;
  saranAi?: boolean; // tombol Saran AI pada kolom teks (D51)
  bisaEdit: boolean;
  bisaAjukan: boolean; // operator atau Kepala Bidang di bidangnya; Kepala SKPD dapat mengubah tetapi tidak mengajukan
  ajukanKabid?: boolean; // Kepala Bidang mengajukan langsung ke Kepala SKPD dengan tanda tangan (D55)
  bisaHapus: boolean; // hanya Draft: penyusun di bidangnya atau Kepala SKPD (D52, D55)
  bisaPeriksa: boolean;
  tahap: string | null;
  catatan: Catatan[];
  penandaPemeriksa: { nama: string; nip: string | null; jabatan: string | null } | null;
  pagu: InfoPagu | null; // null: peran tanpa akses angka pagu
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
  const [ttd, setTtd] = useState(false); // pernyataan tanda tangan elektronik QR dicentang (D56)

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

  async function hapus() {
    // penyusun (operator/Kepala Bidang) menghapus draft bidangnya cukup konfirmasi; Kepala SKPD menulis alasan untuk bidang (D52)
    let alasan: string | null = null;
    if (bisaAjukan) {
      if (!window.confirm("Hapus draft PRA-RKA ini? Draft yang dihapus tidak dapat dikembalikan.")) return;
    } else {
      alasan = window.prompt("Hapus draft PRA-RKA ini? Bidang penyusun akan diberi tahu. Tuliskan alasannya:");
      if (alasan == null) return;
    }
    if (await panggil("hapus", `/api/pra-rka/${data.id}`, { method: "DELETE", body: JSON.stringify({ alasan: alasan ?? undefined }) })) {
      router.push("/pra-rka?dihapus=1");
      router.refresh();
    }
  }

  async function aksi(nama: "ajukan" | "setujui" | "kembalikan") {
    const catatanBaris = Object.entries(catatanBaru).filter(([, v]) => v.trim()).map(([target, isi]) => ({ target, isi }));
    const r = await panggil(nama, `/api/pra-rka/${data.id}/aksi`, {
      method: "POST",
      body: JSON.stringify({ aksi: nama, catatan: catatanUmum, catatanBaris, ...(nama !== "kembalikan" && ttd ? { setuju: true } : {}) }),
    });
    if (r) {
      setCatatanBaru({});
      setCatatanUmum("");
      router.refresh();
    }
  }

  const e = pracek?.jumlah.E ?? 0;
  // Kepala SKPD yang mengubah isian saat menyetujui: wajib simpan & pra-cek bersih (diperiksa juga di server)
  const siapSetujui = !(bisaEdit && bisaPeriksa) || (!ubah && pracekStatus === "SELESAI" && e === 0);
  const siapAjukan = bisaEdit && !ubah && pracekStatus === "SELESAI" && e === 0 && isian.rincian.length > 0;
  // D44: pengajuan diteruskan ke Kepala Bidang (PRA-RKA lama tanpa bidang: Kepala SKPD); tanpa tanda tangan operator
  const tujuanAjukan = data.bidang && !ajukanKabid ? "Kepala Bidang" : "Kepala SKPD";

  return (
    <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="order-2 min-w-0 2xl:order-1">
        <PraRkaForm data={data} isian={isian} setIsian={setIsian} bisaEdit={bisaEdit} bisaPeriksa={bisaPeriksa}
          catatan={catatan} catatanBaru={catatanBaru} setCatatanBaru={setCatatanBaru} saranAi={saranAi} />
      </div>

      <aside className="order-1 grid gap-6 lg:grid-cols-2 2xl:order-2 2xl:sticky 2xl:top-6 2xl:block 2xl:space-y-6 2xl:self-start">
        <Card title="Ringkasan">
          <p className="text-xs text-muted">Total anggaran</p>
          <p className="text-2xl font-bold text-heading">{rupiah(totalIsian(isian))}</p>
          <p className="mt-1 text-xs text-muted">{isian.rincian.length} item belanja</p>
          {pagu && <RingkasPagu pagu={pagu} total={totalIsian(isian)} />}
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
              {bisaAjukan ? (
                <>
                  {ajukanKabid && (
                    <div className="rounded border border-line p-2">
                      <p className="mb-2 text-xs text-muted">Pengajuan Anda sekaligus persetujuan tahap Kepala Bidang.</p>
                      <PernyataanTtd penanda={penandaPemeriksa} centang={ttd} ubah={setTtd} sibuk={!!sibuk} />
                    </div>
                  )}
                  <button onClick={() => aksi("ajukan")} disabled={!!sibuk || !siapAjukan || (ajukanKabid && !ttd)} className="btn btn-primary justify-center">
                    {sibuk === "ajukan" ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Ajukan ke {tujuanAjukan}
                  </button>
                  {!siapAjukan && <p className="text-xs text-muted">Ajukan aktif setelah isian disimpan dan pra-cek bersih dari Error.</p>}
                  {siapAjukan && ajukanKabid && !ttd && <p className="text-xs text-muted">Ajukan aktif setelah pernyataan tanda tangan dicentang.</p>}
                  {siapAjukan && <p className="text-xs text-muted">Disetujui {tujuanAjukan}{tujuanAjukan === "Kepala Bidang" ? " lalu Kepala SKPD" : ""} sebelum diteruskan ke BAPPERIDA.</p>}
                </>
              ) : (
                <p className="text-xs text-muted">Perubahan Anda tercatat di riwayat dan terlihat oleh bidang penyusun. Jalankan pra-cek ulang setelah menyimpan.</p>
              )}
            </div>
          )}
          {bisaHapus && (
            <button onClick={hapus} disabled={!!sibuk} className="btn btn-outline mt-2 w-full justify-center hover:!border-danger hover:!text-danger-ink">
              {sibuk === "hapus" ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Hapus PRA-RKA
            </button>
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
          <Card title={tahap === "Kepala Bidang" || tahap === "Kepala SKPD" ? `Persetujuan ${tahap}` : `Pemeriksaan ${tahap}`}>
            <p className="mb-2 text-xs text-muted">
              Tambahkan catatan per bagian/baris lewat tombol <b>Catatan</b> di form, atau catatan umum di bawah.
              {Object.keys(catatanBaru).length > 0 && <> <Badge tone="danger">{Object.keys(catatanBaru).length} catatan bagian</Badge></>}
            </p>
            <textarea value={catatanUmum} onChange={(e) => setCatatanUmum(e.target.value)} rows={4} className="input mb-3" placeholder="Catatan umum (wajib bila dikembalikan tanpa catatan bagian)" />
            <p className="mb-1 text-xs text-muted">Tanda tangan elektronik (QR){tahap === "Kepala SKPD" ? ", dicetak sebagai penanda tangan RKA" : ""}</p>
            <div className="mb-3"><PernyataanTtd penanda={penandaPemeriksa} centang={ttd} ubah={setTtd} sibuk={!!sibuk} /></div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => aksi("kembalikan")} disabled={!!sibuk} className="btn btn-outline justify-center hover:!border-danger hover:!text-danger-ink">
                {sibuk === "kembalikan" ? <Loader2 size={16} className="animate-spin" /> : <Undo2 size={16} />} Kembalikan
              </button>
              <button onClick={() => aksi("setujui")} disabled={!!sibuk || !ttd || !siapSetujui} title={ttd ? undefined : "Centang pernyataan tanda tangan dulu"} className="btn btn-primary justify-center">
                {sibuk === "setujui" ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Setujui
              </button>
            </div>
            {!siapSetujui && <p className="mt-2 text-xs text-warning-ink">Isian diubah: simpan lalu jalankan pra-cek sampai bersih dari Error sebelum menyetujui.</p>}
            {!ttd && <p className="mt-2 text-xs text-muted">Setujui aktif setelah pernyataan tanda tangan dicentang. Kembalikan tidak memerlukan tanda tangan.</p>}
          </Card>
        )}
      </aside>
    </div>
  );
}

/** Pernyataan tanda tangan elektronik (D56): QR verifikasi dibuat server saat aksi dijalankan. */
function PernyataanTtd({ penanda, centang, ubah, sibuk }: {
  penanda: { nama: string; nip: string | null; jabatan: string | null } | null;
  centang: boolean;
  ubah: (v: boolean) => void;
  sibuk: boolean;
}) {
  return (
    <label className="flex cursor-pointer gap-2 rounded bg-page p-2 text-xs">
      <input type="checkbox" checked={centang} onChange={(e) => ubah(e.target.checked)} disabled={sibuk} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
      <span>
        Saya menyetujui isian PRA-RKA yang tampil saat ini dan membubuhkan tanda tangan elektronik berupa QR yang memuat identitas saya dan waktu penandatanganan.
        {penanda && (
          <span className="mt-1 block"><b className="text-heading">{penanda.nama}</b>
            <span className="block text-muted">{penanda.nip ? `NIP ${penanda.nip}` : "Akun tanpa data pegawai"}{penanda.jabatan ? ` · ${penanda.jabatan}` : ""}</span></span>
        )}
      </span>
    </label>
  );
}
