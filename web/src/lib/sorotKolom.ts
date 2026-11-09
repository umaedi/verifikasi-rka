/**
 * Arahkan pengguna ke kolom form yang dituju temuan pra-cek: gulir ke elemen [data-kolom],
 * beri sorotan, fokuskan inputnya, dan tampilkan tooltip "Isi di sini" / "Pilih di sini".
 *
 * Nilai kolom (dari worker, tools/pra_rka_doc.py kolom_temuan):
 *   sumberDana, lokasi, keluaranTarget, ...  kolom isian
 *   rincian:<id>:<uraian|spesifikasi|satuan|harga|ppn>  kolom satu item
 *   tambahRekening  pilihan "Tambah kode rekening belanja" (hanya saat dapat diedit)
 *   rekening:<kode>  baris kode rekening;  header | indikator | rincian | umum  bagian form
 * Bila kolom persisnya tidak ada (mis. baris sudah dihapus), dipakai induk terdekat.
 */
const LAMA_MS = 3500;

// sama dengan KOLOM_LABEL di tools/pra_rka_doc.py, untuk hasil pra-cek yang belum membawa kolom
const KOLOM_LABEL: Record<string, string> = {
  "rincian anggaran belanja": "tambahRekening", "sumber pendanaan": "sumberDana", "lokasi": "lokasi",
  "penandatangan": "penandatangan", "keluaran": "keluaranTarget", "keluaran sub kegiatan": "keluaranTarget",
  "capaian": "capaianTarget", "capaian program": "capaianTarget", "hasil": "hasilTarget",
  "masukan": "rincian", "alokasi tahun": "rincian", "jumlah anggaran sub kegiatan": "rincian",
  "waktu pelaksanaan": "waktu", "kelompok sasaran": "kelompokSasaran", "keterangan": "keterangan",
};

/** Kolom tujuan temuan: dari worker, atau ditebak dari label lokasi (hasil pra-cek lama). */
export function kolomTemuan(t: { kolom?: string; baris: string }, rincian: { id: string; uraian: string }[]) {
  if (t.kolom) return t.kolom;
  const b = (t.baris ?? "").trim();
  if (!b) return "";
  if (/^5(\.\d+)+$/.test(b)) return `rekening:${b}`;
  const k = KOLOM_LABEL[b.toLowerCase()];
  if (k) return k;
  const item = rincian.filter((r) => r.uraian.trim() === b);
  return item.length === 1 ? `rincian:${item[0].id}` : "header";
}
let bersihkan: (() => void) | null = null;

function cari(kolom: string): HTMLElement | null {
  const q = (k: string) => document.querySelector<HTMLElement>(`[data-kolom="${CSS.escape(k)}"]`);
  const s = kolom.split(":");
  const calon = [kolom];
  if (s[0] === "rincian" && s.length === 3) calon.push(`rincian:${s[1]}`);
  calon.push(s[0] === "rekening" || s[0] === "tambahRekening" ? "rincian" : s[0]);
  for (const k of calon) {
    const el = q(k);
    if (el) return el;
  }
  return null;
}

export function sorotKolom(kolom: string) {
  const el = cari(kolom);
  if (!el) return false;
  bersihkan?.();

  // bagian form & baris tabel hanya disorot; kolom isian juga difokuskan ([data-fokus] diutamakan)
  const kendali = el.matches("section,tr") ? null : el.matches("input,select,textarea,button")
    ? el
    : el.querySelector<HTMLElement>("[data-fokus]") ?? el.querySelector<HTMLElement>("input:not([type=hidden]),select,textarea,button");
  const pilih = !!kendali && (kendali.tagName === "SELECT" || kendali.tagName === "BUTTON");
  const bisaIsi = !!kendali && !(kendali as HTMLInputElement).disabled;
  const teks = el.dataset.tip ?? (bisaIsi ? (pilih ? "Pilih di sini" : "Isi di sini") : "Bagian ini");

  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.add("sorot-kolom");

  const tip = document.createElement("div");
  tip.className = "sorot-tip";
  tip.setAttribute("role", "status");
  tip.textContent = teks;
  document.body.appendChild(tip);
  const posisikan = () => {
    const r = el.getBoundingClientRect();
    tip.style.top = `${Math.max(8, r.top - tip.offsetHeight - 8)}px`;
    tip.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - tip.offsetWidth - 8))}px`;
  };
  posisikan();
  window.addEventListener("scroll", posisikan, true);
  window.addEventListener("resize", posisikan);

  // fokus setelah gulir selesai agar browser tidak melompat
  // data-buka: kolom pilihan (Combobox) langsung dibuka daftarnya
  const fokus = setTimeout(() => {
    if (!bisaIsi) return;
    kendali!.focus({ preventScroll: true });
    if ("buka" in el.dataset && kendali!.tagName === "BUTTON") kendali!.click();
  }, 450);
  const habis = setTimeout(() => bersihkan?.(), LAMA_MS);
  bersihkan = () => {
    clearTimeout(fokus);
    clearTimeout(habis);
    el.classList.remove("sorot-kolom");
    tip.remove();
    window.removeEventListener("scroll", posisikan, true);
    window.removeEventListener("resize", posisikan);
    bersihkan = null;
  };
  return true;
}
