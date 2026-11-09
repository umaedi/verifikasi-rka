/** Hitungan PRA-RKA yang dipakai bersama server & browser (tanpa dependensi server). */
export type Faktor = { volume: number; satuan: string };

export const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September",
  "Oktober", "November", "Desember"];

export const PPN_PILIHAN = [0, 11, 12] as const;

export function volumeDari(koefisien: Faktor[]) {
  return koefisien.reduce((v, f) => v * f.volume, 1);
}

export function satuanDari(koefisien: Faktor[]) {
  // konvensi cetakan SIPD: "Orang / Kali"
  return koefisien.map((f) => f.satuan.trim()).join(" / ");
}

/** jumlah = volume × harga × (1 + PPN), dibulatkan ke rupiah (sama dengan rule VR-11). */
export function jumlahDari(volume: number, harga: number, ppnPersen: number) {
  return Math.round(volume * harga * (1 + ppnPersen / 100));
}
