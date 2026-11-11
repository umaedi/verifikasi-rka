/** Katalog rule verifikasi (PRD §7), dipakai halaman Cara Kerja dan detail temuan. */
export type RuleDef = {
  id: string;
  kelompok: "Kodefikasi & nomenklatur" | "Kinerja & indikator" | "Konsistensi & aritmatika" | "Kewajaran substansi";
  severity: "E" | "W" | "I" | "E/W";
  judul: string;
  cara: string;
  sumber: string;
  contoh?: string;
};

export const RULES: RuleDef[] = [
  { id: "PND", kelompok: "Kodefikasi & nomenklatur", severity: "E", judul: "Penandaan sumber dana pajak daerah", cara: "Khusus pra-cek PRA-RKA. Sumber dana pajak daerah yang ditandai (Opsen PKB, Pajak Air Tanah, PBJT-Tenaga Listrik, Pajak Rokok, Bagi Hasil Pajak Rokok), termasuk level induknya, hanya boleh mendanai sub kegiatan di daftar penandaannya. Untuk Pajak Rokok dan Bagi Hasil Pajak Rokok, rincian di rekening iuran JKN (5.1.02.02.002.00002–00004) juga sah. Satu arah: sub kegiatan di daftar tetap boleh didanai sumber lain, jadi sumber dana tidak dikunci otomatis.", sumber: "Pedoman Penyusunan APBD TA 2027: Penandaan Penggunaan Hasil Penerimaan Pajak Daerah untuk Kegiatan yang Telah Ditentukan", contoh: "Sumber dana Opsen PKB untuk sub kegiatan Penyediaan Jasa Surat Menyurat" },
  { id: "PAGU", kelompok: "Kodefikasi & nomenklatur", severity: "E", judul: "Pagu SKPD", cara: "Khusus pra-cek PRA-RKA. Error bila pagu SKPD tahun berjalan belum ditetapkan BAPPERIDA. Batas total tidak diperiksa di pra-cek (angka pagu hanya untuk Kepala SKPD): persetujuan Kepala SKPD ditolak bila total PRA-RKA yang diteruskan ke pemeriksa, termasuk PRA-RKA ini, melebihi pagu SKPD.", sumber: "Pagu SKPD (D45, D48)", contoh: "Pagu SKPD belum ditetapkan BAPPERIDA" },
  { id: "KLP", kelompok: "Kodefikasi & nomenklatur", severity: "E/W", judul: "Kelengkapan isian PRA-RKA", cara: "Khusus pra-cek PRA-RKA. Error: rincian kosong, sumber pendanaan belum dipilih, target keluaran kosong, harga item Rp0, satuan koefisien berupa angka. Warning: lokasi belum diisi, target capaian/hasil tanpa satuan, salah ketik pada isian teks (kamus), harga satuan di rekening aset non-kapitalisasi (5.1.02.01.004) melebihi batas kapitalisasi.", sumber: "Kelengkapan isian, kamus", contoh: "Satuan \"30000000\" (harga terketik di kolom satuan); target hasil \"90\" → \"90 Persen\"" },
  { id: "VR-01", kelompok: "Kodefikasi & nomenklatur", severity: "E", judul: "Kode sub kegiatan terdaftar", cara: "Kode sub kegiatan pada header dicari di master sub kegiatan kab/kota.", sumber: "Lampiran I.C" },
  { id: "VR-02", kelompok: "Kodefikasi & nomenklatur", severity: "E/W", judul: "Kode sub kegiatan tidak dinonaktifkan", cara: "Status kode dievaluasi pada tanggal acuan. Nonaktif → Error beserta kode pengganti; status konflik di sumber regulasi → Warning.", sumber: "Lampiran II.C, Diktum KEEMPAT", contoh: "2.16.03.2.02.0025 nonaktif sejak 07-05-2026, pengganti 2.16.03.2.02.0042" },
  { id: "VR-03", kelompok: "Kodefikasi & nomenklatur", severity: "E", judul: "Nomenklatur sub kegiatan sama dengan master", cara: "Uraian dibandingkan setelah normalisasi spasi, tanda baca, dan huruf besar/kecil.", sumber: "Lampiran I.C" },
  { id: "VR-04", kelompok: "Kodefikasi & nomenklatur", severity: "E", judul: "Hierarki urusan → kegiatan konsisten", cara: "Kode urusan, bidang, program, kegiatan harus induk dari kode sub kegiatan dan aktif di master hierarki.", sumber: "Lampiran I.C" },
  { id: "VR-05", kelompok: "Kodefikasi & nomenklatur", severity: "E", judul: "Rekening belanja terdaftar & aktif", cara: "Setiap kode rekening dicari di master rekening (format kanonis) dan harus akun 5 (belanja).", sumber: "Lampiran I.J" },
  { id: "VR-06", kelompok: "Kodefikasi & nomenklatur", severity: "W", judul: "Nomenklatur rekening & salah ketik", cara: "Uraian rekening dibandingkan dengan master; uraian/spesifikasi item diperiksa dengan kamus salah ketik.", sumber: "Lampiran I.J, kamus", contoh: "\"WhatsApp Bussines\" → \"Business\"" },
  { id: "VR-07", kelompok: "Kodefikasi & nomenklatur", severity: "E", judul: "Sumber dana terdaftar & konsisten", cara: "Sumber dana header dan rincian harus ada di master sumber pendanaan dan saling sama.", sumber: "Lampiran I.H" },
  { id: "ORG", kelompok: "Kodefikasi & nomenklatur", severity: "I", judul: "Nama perangkat daerah", cara: "Nama organisasi dibandingkan dengan nomenklatur perangkat daerah untuk gabungan urusan yang sama.", sumber: "Lampiran I.G" },
  { id: "VR-08", kelompok: "Kinerja & indikator", severity: "W", judul: "Indikator sesuai master", cara: "Indikator keluaran dibandingkan dengan master; indikator yang identik dengan sub kegiatan lain disarankan sebagai kode yang tepat.", sumber: "Lampiran I.C" },
  { id: "VR-09", kelompok: "Kinerja & indikator", severity: "W", judul: "Indikator lengkap", cara: "Capaian, masukan, keluaran, dan hasil harus ada dengan tolak ukur dan target terisi.", sumber: "Format DPA/RKA" },
  { id: "VR-10", kelompok: "Kinerja & indikator", severity: "W", judul: "Satuan target sesuai master", cara: "Satuan target keluaran dibandingkan dengan satuan indikator master.", sumber: "Lampiran I.C" },
  { id: "VR-11", kelompok: "Konsistensi & aritmatika", severity: "E", judul: "Jumlah = koefisien × harga × (1 + PPN)", cara: "Dihitung ulang untuk setiap item, kolom sebelum dan setelah.", sumber: "Format DPA/RKA" },
  { id: "VR-12", kelompok: "Konsistensi & aritmatika", severity: "E", judul: "Rekap berjenjang cocok", cara: "Item → rekening → total sub kegiatan → alokasi tahun di header → target indikator masukan.", sumber: "Format DPA/RKA" },
  { id: "VR-13", kelompok: "Konsistensi & aritmatika", severity: "E", judul: "Selisih = setelah − sebelum", cara: "Diperiksa per rekening dan per item.", sumber: "Format DPA/RKA" },
  { id: "VR-14", kelompok: "Konsistensi & aritmatika", severity: "E", judul: "Rencana realisasi = total anggaran", cara: "Jumlah 12 bulan dibandingkan dengan total anggaran dan baris Jumlah. Tidak berlaku untuk RKA (tanpa rencana realisasi).", sumber: "Format DPA" },
  { id: "VR-15", kelompok: "Konsistensi & aritmatika", severity: "W", judul: "Tidak ada item duplikat", cara: "Rekening, uraian, spesifikasi, dan nilai yang identik dihitung sebagai duplikat.", sumber: "—" },
  { id: "VR-16", kelompok: "Kewajaran substansi", severity: "W", judul: "Spesifikasi item memadai", cara: "Spesifikasi wajib ada dan tidak sekadar mengulang uraian. Belanja pegawai, hibah, dan bansos dikecualikan; pada belanja barang, spesifikasi yang mengulang uraian cukup Info.", sumber: "Format DPA/RKA" },
  { id: "VR-17", kelompok: "Kewajaran substansi", severity: "W", judul: "PPN 0% pada jasa pihak ketiga", cara: "SSH belum termasuk PPN, jadi item jasa pihak ketiga (5.1.02.02) dengan PPN 0% perlu dianggarkan PPN-nya bila penyedia PKP, atau dilampiri dasar pembebasan. Rekening yang bukan objek PPN dikecualikan: honorarium & jasa tenaga perorangan, PPPK, iuran jaminan, pajak/bea, tagihan utilitas.", sumber: "Ketentuan perpajakan" },
  { id: "VR-18", kelompok: "Kewajaran substansi", severity: "W", judul: "Uraian item tidak lazim", cara: "Uraian/spesifikasi dicocokkan dengan kamus kata kunci (mis. langganan AI, layanan hiburan).", sumber: "Kamus internal", contoh: "\"Layanan AI ChatGPT Plus\" pada Belanja Jasa Konversi Aplikasi" },
  { id: "VR-19", kelompok: "Kewajaran substansi", severity: "I", judul: "Realisasi menumpuk di satu bulan", cara: "Seluruh anggaran direncanakan di satu bulan padahal pelaksanaan berbulan-bulan. Tidak berlaku untuk RKA.", sumber: "Praktik baik" },
  { id: "VR-20", kelompok: "Kewajaran substansi", severity: "I", judul: "Alokasi tahun-1 = 0 padahal ada riwayat", cara: "Belum dievaluasi: membutuhkan data riwayat anggaran tahun sebelumnya.", sumber: "Format DPA/RKA" },
  { id: "VR-21", kelompok: "Kewajaran substansi", severity: "E", judul: "Disusun setelah penonaktifan berlaku", cara: "Tanggal dokumen pada/setelah tanggal penonaktifan tetapi masih memakai kode lama.", sumber: "Diktum KEEMPAT/KEENAM" },
];

export const RULE_BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));

export const BOBOT = { E: 20, W: 5, I: 1 } as const;
/** Batas potongan per rule per dokumen; null = tanpa batas. Harus sama dengan tools/verify_dppa.py. */
export const BATAS = { E: null, W: 15, I: 3 } as const;

/** Skor kepatuhan (PRD §7.6, D19, D24): hanya temuan OPEN/ACCEPT yang dihitung,
 *  potongan dijumlahkan per rule lalu dibatasi menurut severity. */
export function hitungSkor(findings: { ruleId: string; severity: "E" | "W" | "I"; status: string }[]): number {
  const potong = new Map<string, { sev: "E" | "W" | "I"; nilai: number }>();
  for (const f of findings) {
    if (f.status !== "OPEN" && f.status !== "ACCEPT") continue;
    const k = `${f.ruleId}|${f.severity}`;
    const p = potong.get(k) ?? { sev: f.severity, nilai: 0 };
    p.nilai += BOBOT[f.severity];
    potong.set(k, p);
  }
  let total = 0;
  for (const { sev, nilai } of potong.values()) {
    const batas = BATAS[sev];
    total += batas === null ? nilai : Math.min(nilai, batas);
  }
  return Math.max(0, 100 - total);
}
