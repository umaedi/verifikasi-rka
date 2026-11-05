/** Langkah proses verifikasi yang ditampilkan sebagai stepper (worker/worker.py memperbarui status). */
export type StepStatus = "pending" | "running" | "done" | "failed";
export type Step = {
  kode: "unggah" | "pracek" | "ekstraksi" | "validasi" | "selesai";
  label: string;
  penjelasan: string;
  status: StepStatus;
  mulai?: string;
  selesai?: string;
  detail?: string;
};

export const LANGKAH: Omit<Step, "status">[] = [
  { kode: "unggah", label: "Unggah & sidik jari", penjelasan: "Berkas disimpan utuh dan dihitung SHA-256-nya; dokumen yang sama persis tidak bisa diunggah dua kali." },
  { kode: "pracek", label: "Pra-cek", penjelasan: "Memastikan PDF hasil SIPD punya lapisan teks (bukan hasil scan) dan menghitung jumlah halaman." },
  { kode: "ekstraksi", label: "Ekstraksi", penjelasan: "Membaca header, indikator kinerja, rekening & rincian belanja, serta rencana realisasi bulanan dari sel tabel sesuai jenis dokumen yang dipilih, lalu memeriksa kecocokan totalnya." },
  { kode: "validasi", label: "Pencocokan master & rule", penjelasan: "Mencocokkan kode ke master Kepmendagri 050-5889/2021 + Perubahan I–IV, lalu menjalankan rule VR-01 s.d. VR-21." },
  { kode: "selesai", label: "Hasil & skor", penjelasan: "Menyimpan temuan beserta rujukan halaman dan menghitung skor kepatuhan." },
];

export function progressAwal(): Step[] {
  const t = new Date().toISOString();
  return LANGKAH.map((l) =>
    l.kode === "unggah" ? { ...l, status: "done", mulai: t, selesai: t } : { ...l, status: "pending" },
  );
}
