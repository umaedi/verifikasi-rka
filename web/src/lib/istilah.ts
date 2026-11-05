/** Kamus istilah untuk halaman Cara Kerja. */
export type Istilah = { istilah: string; arti: string };

export const ISTILAH: { kelompok: string; daftar: Istilah[] }[] = [
  {
    kelompok: "Aturan & hasil verifikasi",
    daftar: [
      { istilah: "VR (VR-01 … VR-21)", arti: "Verification Rule: aturan verifikasi bernomor urut. Setiap VR memeriksa satu hal tertentu, misalnya VR-02 memeriksa apakah kode sub kegiatan sudah dinonaktifkan. Daftar lengkapnya ada di bagian 3." },
      { istilah: "ORG", arti: "Aturan tambahan yang membandingkan nama organisasi/unit di dokumen dengan nomenklatur perangkat daerah di Lampiran G. Bersifat Info." },
      { istilah: "Temuan", arti: "Hasil satu aturan yang tidak terpenuhi pada satu lokasi di dokumen, lengkap dengan nilai seharusnya, nilai tertulis, dan rujukan regulasi." },
      { istilah: "Severity (E / W / I)", arti: "Tingkat keparahan temuan. Error = melanggar kodefikasi atau aritmatika dan wajib diperbaiki; Warning = perlu justifikasi dari SKPD; Info = catatan praktik baik." },
      { istilah: "Skor kepatuhan", arti: "Nilai 0–100 yang dikurangi oleh temuan yang belum diabaikan. Potongan Warning dan Info dibatasi per aturan agar aturan yang dinilai per item tidak menenggelamkan skor (lihat bagian 4)." },
      { istilah: "Cakupan rule", arti: "Daftar aturan yang benar-benar dievaluasi pada satu dokumen beserta alasan bila tidak, mis. VR-14 tidak berlaku untuk RKA karena RKA tidak memuat rencana realisasi." },
      { istilah: "Tinjauan verifikator", arti: "Keputusan verifikator atas setiap temuan: temuan valid, diabaikan, atau salah deteksi. Diabaikan dan salah deteksi wajib disertai catatan dan tidak mengurangi skor." },
      { istilah: "Master provisional", arti: "Tanda bahwa temuan bersandar pada data master hasil ekstraksi yang belum divalidasi BPKAD." },
    ],
  },
  {
    kelompok: "Dokumen anggaran",
    daftar: [
      { istilah: "SIPD", arti: "Sistem Informasi Pemerintahan Daerah, aplikasi Kemendagri tempat RKA dan DPA disusun dan dicetak. Aplikasi ini membaca PDF hasil cetak SIPD." },
      { istilah: "RKA-SKPD", arti: "Rencana Kerja dan Anggaran Satuan Kerja Perangkat Daerah: dokumen usulan anggaran SKPD. Pilih jenis RKA saat unggah, baik RKA murni maupun RKA perubahan." },
      { istilah: "DPA / Perubahan DPA / DPPA", arti: "Dokumen Pelaksanaan Anggaran setelah APBD ditetapkan, perubahannya, dan Dokumen Pelaksanaan Pergeseran Anggaran. Ketiganya memakai format cetak yang sama; pilih jenis DPA saat unggah." },
      { istilah: "Sub kegiatan", arti: "Unit terkecil nomenklatur perencanaan, berkode 6 segmen (mis. 2.16.03.2.02.0042). Satu berkas DPA/RKA berisi rincian satu sub kegiatan." },
      { istilah: "Kode rekening", arti: "Kode akun belanja 6 segmen: akun.kelompok.jenis.objek.rincian objek.sub rincian objek (mis. 5.1.02.02.001.00046)." },
      { istilah: "Indikator kinerja", arti: "Capaian, masukan, keluaran, dan hasil sub kegiatan beserta tolak ukur dan targetnya." },
      { istilah: "Koefisien", arti: "Volume item belanja beserta satuannya, mis. \"3 Orang x 12 Bulan\" = 36. Jumlah item = koefisien × harga × (1 + PPN)." },
      { istilah: "SSH", arti: "Standar Satuan Harga yang ditetapkan pemda sebagai acuan harga item belanja. Di Tulang Bawang SSH belum termasuk PPN." },
      { istilah: "PPN dan PKP", arti: "Pajak Pertambahan Nilai dan Pengusaha Kena Pajak. Jasa dari penyedia PKP dikenai PPN, sedangkan honorarium perorangan, iuran, pajak, dan tagihan utilitas bukan objek PPN." },
    ],
  },
  {
    kelompok: "Master & regulasi",
    daftar: [
      { istilah: "Kepmendagri 050-5889/2021", arti: "Keputusan Mendagri tentang hasil verifikasi, validasi, dan inventarisasi klasifikasi, kodefikasi, dan nomenklatur perencanaan pembangunan dan keuangan daerah. Menjadi master dasar." },
      { istilah: "Perubahan I–IV", arti: "Empat Kepmendagri pemutakhiran (2023, 2024, 2025, 2026) yang menambah, mengubah, dan menonaktifkan kode. Versi terbaru menang." },
      { istilah: "Lampiran I dan II", arti: "Lampiran I memuat kode yang berlaku (C sub kegiatan, G perangkat daerah, H sumber pendanaan, J rekening). Lampiran II memuat kode yang dinonaktifkan." },
      { istilah: "Diktum", arti: "Butir ketetapan dalam badan keputusan, mis. Diktum KEEMPAT yang mengatur masa berlaku penonaktifan kode." },
      { istilah: "Master data", arti: "Gabungan seluruh kode dan nomenklatur dari kelima Kepmendagri yang dipakai sebagai acuan pencocokan. Dapat dicari di menu Master Data." },
      { istilah: "Nonaktif", arti: "Kode yang sudah dinonaktifkan sejak tanggal tertentu dan tidak boleh dipakai lagi. Dipakainya kode nonaktif menghasilkan Error VR-02." },
      { istilah: "Kode pengganti", arti: "Kode aktif yang disarankan menggantikan kode nonaktif, berdasarkan kesamaan indikator dalam kegiatan yang sama." },
      { istilah: "Konflik", arti: "Kode yang di regulasi yang sama tercantum aktif sekaligus dinonaktifkan. Dilaporkan sebagai Warning sampai BPKAD memutuskan." },
      { istilah: "Kode lintas urusan (X.XX)", arti: "Kode generik untuk program penunjang yang berlaku di semua urusan, mis. X.XX.01.2.01.0001. Dicocokkan dengan kode konkret di dokumen seperti 2.16.01.2.01.0001." },
      { istilah: "Tanggal acuan", arti: "Tanggal yang dipakai untuk menilai status kode, biasanya tanggal verifikasi. Kode yang sudah nonaktif per tanggal ini dilaporkan." },
      { istilah: "Tanggal dokumen", arti: "Tanggal penyusunan yang tercantum di dokumen. Bila disusun setelah kode dinonaktifkan tetapi masih memakai kode lama, muncul Error VR-21." },
    ],
  },
  {
    kelompok: "Proses",
    daftar: [
      { istilah: "Ekstraksi", arti: "Proses membaca isi PDF menjadi data terstruktur: header, indikator, rekening, item belanja, dan rencana realisasi." },
      { istilah: "Sel tabel", arti: "SIPD mencetak tabel bergaris, sehingga setiap nilai dibaca dari selnya masing-masing dan dipetakan ke kolom menurut judul kolomnya." },
      { istilah: "Pemeriksaan konsistensi", arti: "Pengecekan bahwa jumlah item = nilai rekening = total sub kegiatan setelah ekstraksi. Karena SIPD menghitung otomatis, ketidakcocokan menandakan salah baca dan ditandai \"PERLU DICEK\"." },
      { istilah: "Sidik jari (SHA-256)", arti: "Kode unik yang dihitung dari isi berkas. Berkas yang sama persis tidak dapat diunggah dua kali, dan bukti bahwa berkas tidak berubah tetap tersimpan." },
      { istilah: "Versi mesin", arti: "Kode versi aturan dan kamus yang dipakai saat verifikasi. Dokumen yang sama dengan versi mesin yang sama selalu menghasilkan temuan yang sama." },
      { istilah: "Proses ulang", arti: "Menjalankan verifikasi lagi atas berkas yang sama, mis. setelah aturan atau master diperbarui. Tinjauan sebelumnya akan dihapus." },
    ],
  },
];
