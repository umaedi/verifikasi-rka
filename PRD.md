# PRD — MADUARO TUBA (Aplikasi PRA-RKA & Verifikasi RKA/DPA)

| Field               | Nilai                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Nama produk         | **MADUARO TUBA** — Manajemen Data keuangan dan Rencana Organisasi Tulang Bawang; tagline *Merajut Usulan, Menyelaraskan Anggaran, Membangun Tulang Bawang* (nama teknis tetap `verifikasi-rka`) |
| Versi dokumen       | 0.7 (draft, ringkasan status implementasi)                                                                                                                               |
| Tanggal             | 9 Desember 2026                                                                                                                                                          |
| Status              | **Draft — menunggu review**                                                                                                                                              |
| Pemilik produk      | _(isi nama)_                                                                                                                                                             |
| Dokumen acuan       | `ARCHITECTURE.md`, `docs/rencana-pra-rka.md`, `docs/ringkasan-sumber-dokumen.md`, `data/manifest/scope.json`, Kepmendagri 050-5889/2021 + Perubahan I–IV, contoh DPA/RKA Kab. Tulang Bawang |

> Dokumen ini adalah draft. Bagian **§14 Keputusan** memuat keputusan yang sudah ditetapkan dan pertanyaan yang masih perlu Anda konfirmasi.

## Ringkasan status implementasi

Status per 9 Desember 2026, diperiksa terhadap kode. Versi produksi berjalan di `maduaro.tulangbawangkab.go.id` (build 11 November 2026). Gunakan tabel ini dan [ARCHITECTURE.md](ARCHITECTURE.md) untuk menilai fitur yang tersedia. Tanda ✅ pada judul FR di §6 menandai kebutuhan yang sudah diterapkan.

| Area | Status |
| --- | --- |
| Modul A — PRA-RKA | Penyusunan oleh operator bidang dengan pilihan master Kepmendagri, hitungan di server, dan pra-cek oleh worker (rule verifikasi + KLP, PAGU, PND). Alur Kepala Bidang → Kepala SKPD → BAPPERIDA → BPKAD dengan catatan per baris, revisi, versi, riwayat, dan tanda tangan kanvas pada setiap persetujuan. Cetak bergaya SIPD, ekspor Excel, dan pencocokan cetakan SIPD setelah disetujui. Tahun PRA-RKA saat ini tetap 2027. |
| Modul B — verifikasi PDF SIPD | Unggah PDF digital ≤ 25 MB (profil `DPA` atau `RKA`), ekstraksi sel tabel, rule `VR-01`–`VR-21` dan `ORG`, skor, review, penampil PDF per halaman, dan ekspor Excel. Hanya admin dan verifikator BPKAD. |
| Master Kepmendagri | 050-5889/2021 + Perubahan I–IV, bagian C, G, H, J beserta penonaktifan, serta `master_penandaan` (Pedoman APBD 2027). Seluruhnya `provisional`, menunggu validasi BPKAD. |
| Akun dan akses | Akun lokal NIP + kata sandi yang dikelola admin, penguncian setelah percobaan gagal, dan wajib ganti sandi sementara. Hak lihat PRA-RKA per bidang/SKPD. SSO SIAPTUBA tersedia di kode tetapi tidak dikonfigurasi di produksi (D41). |
| Kerahasiaan | Tanda air "RAHASIA" + nama, NIP, dan waktu di semua halaman setelah login dan di cetakan; Excel ditandai identitas pengunduh; pembukaan cetakan tercatat di audit. PDF asli yang diunduh belum diberi stempel. |
| Integrasi SIAPTUBA | Pencarian pegawai berdasarkan NIP langsung ke basis data SIAPTUBA (baca saja). Notifikasi lewat outbox dan endpoint HMAC; tanpa `SIAPTUBA_NOTIF_URL`/`SECRET` notifikasi hanya tercatat. |
| Pagu | Pagu SKPD per tahun diisi BAPPERIDA dan hanya ditampilkan ke Kepala SKPD. Indikator Renja (P3) dan standar harga (P6) menunggu data. |

Celah yang masih terbuka berdasarkan kode:

- `VR-20` tidak dievaluasi karena butuh riwayat anggaran tahun sebelumnya.
- Proses ulang dokumen Modul B menghapus temuan dan keputusan review sebelumnya. Riwayat hasil per proses dan kebijakan retensi PDF, temuan, dan revisi belum ditetapkan.
- Hasil verifikasi belum diikat ke identitas impor master (`master_imports`). `engine_version` hanya mencakup `verify_dppa.py`, `kamus.json`, dan `pra_rka_doc.py`.
- Fungsi status master mengenali `belum_berlaku`, tetapi pemeriksaan subkegiatan belum menghasilkan temuan khusus untuk status itu.
- Laporan verifikasi PDF hanya tersedia sebagai Excel; ekspor laporan PDF dan sorotan baris di PDF belum ada.
- Manifest memperlakukan Bagian C 2026 sebagai `snapshot`, sedangkan [ringkasan sumber awal](docs/ringkasan-sumber-dokumen.md) pernah menyebutnya `diff`. Perbedaan ini menentukan status kode yang absen dari lampiran dan perlu dikonfirmasi bersama BPKAD.

### Riwayat perubahan

| Versi | Tanggal    | Perubahan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0.1   | 2026-11-03 | Draft awal                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 0.2   | 2026-11-04 | Disesuaikan dengan hasil Sprint 0: status master `konflik` (FR-03, D14), format kode rekening kanonis (D15), `master_hierarki` dan kolom master lengkap (§8), sifat sumber per dokumen×bagian (FR-07b), pemakaian master `provisional` (FR-07c), rule ORG + skor (§7), Lampiran A untuk semua versi, perbaikan inkonsistensi status/severity                                                                                                                                                                                                                                                                                                                 |
| 0.2.1 | 2026-11-04 | Keputusan D16 (VR-02 tetap Error), D17 (master `provisional` dipakai selama uji coba), D18 (kode pengganti heuristik), D19 (rumus skor)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 0.3   | 2026-11-04 | Fase A: aplikasi terpisah yang ditautkan dari SIAPTUBA sebagai modul eksternal + SSO (D20), antrean tabel `documents` (D21); §9 layar aktual, §11 arsitektur aktual, §12 status                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 0.3.1 | 2026-11-05 | Ekstraksi berbasis sel tabel + profil DPA/RKA (D22), rencana ekstraksi hybrid dengan AI di nawasena (D23), pencocokan kode lintas urusan `X.XX`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 0.3.2 | 2026-11-05 | Kalibrasi VR-17 dan batas potongan skor per rule (D24)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 0.4   | 2026-11-05 | **Alur baru dari BPKAD**: aplikasi menjadi tempat menyusun & menyetujui **PRA-RKA** (SKPD → BAPPERIDA → BPKAD) sebelum input SIPD (D25–D34). Modul A PRA-RKA (FR-10..FR-18) + Modul B verifikasi cetakan SIPD; peran baru; data SKPD & pegawai dari SIAPTUBA; rule KLP; data model, layar, arsitektur, dan rencana rilis diperbarui                                                                                                                                                                                                                                                                                                                          |
| 0.5   | 2026-11-09 | **P4 selesai + tanda tangan + notifikasi**: tanda tangan kanvas Kepala SKPD (ajukan) & pemeriksa (setujui) terikat SHA-256 versi (FR-19, D35–D36); notifikasi push lewat endpoint HMAC SIAPTUBA + outbox (FR-20, D37); cetak/ekspor mengikuti cetakan SIPD murni (FR-15, D38); pencocokan cetakan SIPD (FR-16, D39); pertanyaan terbuka 4–8 dijawab (D40)                                                                                                                                                                                                                                                                                                    |
| 0.6   | 2026-11-10 | **Masukan demo Kabid Anggaran BPKAD**: temuan pra-cek menuju kolom isian & keterangan kode rekening Kepmendagri saat memilih rekening (D46); **akun lokal** NIP + kata sandi dikelola admin, SSO tidak dipakai untuk saat ini (FR-21, D41); SKPD & bidang dikelola aplikasi (D43); peran Kepala Bidang & Kepala SKPD, hak lihat per bidang (FR-14, D42); Kepala SKPD mengelola bidang SKPD-nya (D47). Pagu SKPD dari BAPPERIDA, angka pagu hanya untuk Kepala SKPD, Kepala SKPD dapat mengubah/menghapus PRA-RKA bidang (FR-17, D45, D48); alur Kepala Bidang → Kepala SKPD → BAPPERIDA → BPKAD tanpa bulk, tanda tangan saat menyetujui (FR-13, FR-19, D44) |
| 0.7   | 2026-12-09 | Ringkasan status implementasi diperiksa terhadap kode produksi dan celah yang masih terbuka; §12 diperbarui untuk penandaan pajak daerah (rule PND, D50, 2026-11-11), pagu SKPD, dan akun lokal |

---

## 1. Latar Belakang

Penyusunan RKA-SKPD/DPPA wajib mengikuti klasifikasi, kodefikasi, dan nomenklatur yang dibakukan Kementerian Dalam Negeri melalui Permendagri 90/2019 beserta pemutakhirannya (terakhir **Kepmendagri 900.1-861/2026**, berlaku 7 Mei 2026).

Masalah yang ditemukan pada dokumen contoh (DPPA Kab. Tulang Bawang, TA 2026):

- Sub-kegiatan `2.16.03.2.02.0025` **sudah dinonaktifkan** oleh Kepmendagri 2026 (Lampiran II.C), tetapi masih dipakai — penggantinya `2.16.03.2.02.0042`.
- Salah ketik nomenklatur ("WhatsApp **Bussines**").
- Item belanja tidak lazim pada objek tertentu (langganan AI pada _Belanja Jasa Konversi Aplikasi_).
- PPN 0% tanpa dasar, spesifikasi item hanya mengulang uraian, realisasi 100% di satu bulan.
- Pemeriksaan manual 2.684 halaman lampiran tidak praktis dan rawan lolos.

Dibutuhkan alat yang dapat **memeriksa dokumen anggaran secara otomatis, konsisten, dan dapat diaudit**, dengan rujukan langsung ke pasal/lampiran regulasi.

**Perubahan arah (diskusi dengan BPKAD, 5 November 2026).** Memeriksa RKA setelah dicetak dari SIPD berarti kesalahan baru ketahuan setelah terlanjur diinput. Alur penganggaran yang disepakati:

```
SKPD menyusun PRA-RKA ─► BAPPERIDA memeriksa ─setuju─► BPKAD memeriksa ─setuju─► SKPD input ke SIPD
         ▲                       │ revisi                      │ revisi
         └───────────────────────┴─────────────────────────────┘
```

Isian yang diatur Kepmendagri (klasifikasi sub kegiatan, sumber pendanaan, kode rekening, indikator keluaran beserta satuannya) **dipilih dari master**, bukan diketik, sehingga SKPD tidak bisa mengarang kode dan nomenklatur. Fitur verifikasi cetakan SIPD yang sudah dibangun tetap dipakai untuk DPA berjalan dan untuk memastikan yang diinput ke SIPD sama dengan PRA-RKA yang disetujui.

---

## 2. Tujuan & Metrik Keberhasilan

### 2.1 Tujuan

1. **Mencegah kesalahan sejak penyusunan**: SKPD menyusun PRA-RKA dengan isian Kepmendagri yang dipilih dari master dan diperiksa otomatis sebelum diajukan.
2. **Persetujuan berjenjang yang tercatat**: BAPPERIDA (perencanaan) lalu BPKAD (penganggaran) menyetujui atau mengembalikan dengan catatan per bagian/baris, dengan riwayat dan versi.
3. Memverifikasi kepatuhan kodefikasi & nomenklatur RKA/DPA cetakan SIPD terhadap master regulasi, serta konsistensi internalnya (hierarki, indikator, aritmatika, rekap).
4. Memastikan RKA yang diinput ke SIPD **sama** dengan PRA-RKA yang disetujui.
5. Menghasilkan temuan yang dapat ditelusuri ke baris dokumen + rujukan regulasi, dan mengurangi waktu pemeriksaan manual dari jam ke menit.

### 2.2 Metrik

| Metrik                                                  | Target MVP                                                                            |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Waktu verifikasi 1 DPPA (≤10 hlm, PDF digital)          | < 1 menit                                                                             |
| Presisi ekstraksi angka (vol/harga/jumlah)              | ≥ 99%                                                                                 |
| Presisi ekstraksi teks nomenklatur                      | ≥ 98% (PDF digital), ≥ 95% (scan, wajib review)                                       |
| Recall rule kode tidak aktif                            | 100% (tidak boleh lolos; kode `konflik` dihitung tertangkap bila menghasilkan temuan) |
| Temuan memiliki rujukan baris + regulasi                | 100%                                                                                  |
| False positive pada dokumen patuh                       | ≤ 2%                                                                                  |
| Isian Kepmendagri pada PRA-RKA yang dipilih dari master | 100% (sub kegiatan, sumber pendanaan, kode rekening, indikator & satuan keluaran)     |
| PRA-RKA diajukan dengan pra-cek berisi Error            | 0 (tombol Ajukan terkunci)                                                            |
| PRA-RKA disetujui yang cocok dengan cetakan SIPD        | 100% (pencocokan otomatis, P4)                                                        |

---

## 3. Pengguna & Peran

| Peran (kode)                                        | Kebutuhan utama                                                                                                                                          |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Operator SKPD** (`operator_skpd`)                 | Menyusun, menjalankan pra-cek, mengajukan, dan merevisi PRA-RKA **bidangnya sendiri**                                                                    |
| **Kepala Bidang** (`kepala_bidang`)                 | Melihat PRA-RKA bidangnya; menyetujui/mengembalikan dengan tanda tangan sebelum Kepala SKPD (D44); ikut menyusun, mengubah, mengajukan, dan menghapus Draft bidangnya (D55)                                                        |
| **Kepala SKPD** (`kepala_skpd`)                     | Melihat PRA-RKA & pagu seluruh SKPD; mengubah PRA-RKA bidang (D48) dan menghapus yang masih Draft (D52); mengelola bidang (D47) dan akun Operator/Kepala Bidang SKPD-nya (D54); menyetujui ke BAPPERIDA & menandatangani RKA (D44) |
| **Verifikator BAPPERIDA** (`verifikator_bapperida`) | Memeriksa sisi perencanaan: program, sub kegiatan, indikator, pagu; setujui atau kembalikan dengan catatan                                               |
| **Verifikator BPKAD** (`verifikator_bpkad`)         | Memeriksa sisi penganggaran: rekening, item, harga, PPN, total; setujui atau kembalikan; verifikasi cetakan SIPD                                         |
| **Admin** (`admin`)                                 | Master regulasi, akun pengguna (NIP, peran, SKPD, bidang, kata sandi), SKPD & bidang, aturan & kamus                                                     |
| **Pimpinan** (Fase 2)                               | Dashboard ringkas & rekap kepatuhan                                                                                                                      |

Login memakai **akun lokal** (NIP + kata sandi) yang dibuat admin; peran, SKPD, dan bidang ditetapkan pada akun (FR-21, D41). SSO SIAPTUBA (D20) tidak dipakai untuk saat ini; kodenya dipertahankan dan tombolnya hanya muncul bila dikonfigurasi. Peran `verifikator` lama menjadi `verifikator_bpkad` (D25).

## 4. Ruang Lingkup

### 4.1 Termasuk (MVP)

**Modul A — PRA-RKA (alur utama)**

- Penyusunan PRA-RKA **TA 2027, RKA murni**, satu PRA-RKA per sub kegiatan (D26, D27).
- Isian Kepmendagri dari dropdown master; isian di luar Kepmendagri diinput manual sampai datanya tersedia (D28).
- Pra-cek otomatis (rule VR + KLP), alur persetujuan BAPPERIDA → BPKAD dengan catatan per bagian/baris, versi, dan riwayat.
- Data SKPD dan pegawai disalin dari SIAPTUBA (`bpkad_skpds`, `profiles`) (D32).
- Berikutnya: cetak/ekspor PRA-RKA untuk input SIPD dan pencocokan cetakan SIPD (P4); pagu indikatif & indikator Renja (P3); standar harga SSH (P6).

**Modul B — Verifikasi cetakan SIPD**

- **Tahap 0 — Master data kabupaten/kota** (prasyarat, dikerjakan lebih dulu):
  - Sumber: Kepmendagri 050-5889/2021 (master dasar) + Perubahan I (900.1.15.5-1317/2023), II (900.1.15.5-3406/2024), III (900.1-2850/2025), IV (900.1-861/2026).
  - Cakupan: **C** (sub-kegiatan kab/kota) beserta hierarki urusan/bidang/program/kegiatan, **G** (organisasi kab/kota), **H** (sumber pendanaan), **J** (rekening anggaran/LRA), dan seluruh **penonaktifan** terkait.
  - I (neraca) dan K (LO) ditunda ke Fase 2.
  - **Tanpa split fisik PDF**: ekstraksi memakai _scope manifest_ (rentang halaman per bagian). File asli tetap utuh, nomor halaman rujukan tidak berubah.
  - Konsolidasi: base + patch berurutan, **versi terbaru menang**, penonaktifan **akumulatif**.
  - Validasi data master oleh **BPKAD** (status per baris: `provisional → verified/rejected`).
- Unggah **DPPA/RKA-SKPD** berformat **PDF hasil SIPD** (punya lapisan teks) — 1 SKPD per dokumen.
- Ekstraksi otomatis: header anggaran, indikator, baris rincian belanja, rekap, realisasi bulanan.
- Validasi terhadap **master data kabupaten/kota** hasil tahap 0.
- Rule engine dengan tingkat keparahan (Error/Warning/Info) dan skor kepatuhan.
- Laporan temuan per baris + ekspor Excel/PDF.
- Manajemen versi master regulasi (berlaku mulai tanggal tertentu).
- Jejak audit: file asli, hash, waktu proses, versi aturan.

### 4.2 Tidak termasuk (MVP)

- Koreksi otomatis dokumen / generate ulang DPPA.
- RKA perubahan (kolom sebelum/sesudah) di Modul A; menyusul setelah RKA murni (D26).
- Input otomatis ke SIPD: PRA-RKA yang disetujui tetap diinput SKPD secara manual ke SIPD, lalu dicocokkan (P4).
- Integrasi langsung API SIPD (masuk Fase 2).
- OCR untuk dokumen hasil scan (Fase 2; MVP hanya memberi peringatan bila PDF tidak punya text layer).
- Multi-tenant / multi-pemda dalam satu instance (Fase 2).
- Tanda tangan elektronik (persetujuan berjenjang di Modul A memakai akun SSO + riwayat, bukan TTE).
- Verifikasi dokumen perencanaan (Renstra/Renja/RKPD) — fokus dokumen penganggaran.

---

## 5. Alur Pengguna Utama

### 5.1 Modul A — PRA-RKA

```
Operator SKPD: Susun PRA-RKA ──► pilih sub kegiatan (Kepmendagri, sesuai bidang urusan SKPD)
      │                           hierarki & indikator keluaran terisi otomatis
      ▼
Isi identitas, indikator, rincian belanja ──► Simpan ──► Pra-cek (worker, rule VR + KLP)
      │                                                        │ ada Error → perbaiki
      ▼                                                        ▼
Ajukan (hanya bila pra-cek bersih dari Error, versi +1, snapshot)
      │
      ▼
Verifikator BAPPERIDA ──kembalikan + catatan──► REVISI ──► SKPD perbaiki & ajukan ulang
      │ setujui                                   (kembali ke tahap yang mengembalikan)
      ▼
Verifikator BPKAD ──kembalikan + catatan──► REVISI
      │ setujui
      ▼
DISETUJUI ──► SKPD input ke SIPD ──► (P4) unggah cetakan SIPD → dicocokkan dengan PRA-RKA
```

Status PRA-RKA: `DRAFT → DIAJUKAN_BAPPERIDA → DIAJUKAN_BPKAD → DISETUJUI`, dengan `REVISI` saat dikembalikan. Status pra-cek terpisah: `BELUM → ANTRE → PROSES → SELESAI | GAGAL`; setiap simpan mengembalikan pra-cek ke `BELUM`.

### 5.2 Modul B — Verifikasi cetakan SIPD

```
Unggah PDF ──► Pra-cek (text layer, jenis dokumen, halaman)
      │
      ▼
Ekstraksi (header, indikator, baris belanja, rekap)
      │
      ▼
Normalisasi (kode, angka, teks, tanggal)
      │
      ▼
Validasi (rule engine, master sesuai tanggal dokumen)
      │
      ▼
Review temuan (filter severity, tandai terima/abaikan + alasan)
      │
      ▼
Laporan + ekspor (Excel/PDF) ──► riwayat dokumen
```

Status dokumen: `DRAFT → EXTRACTING → EXTRACTED → VALIDATED → REVIEWED → FINAL`. Status samping: `EXTRACTED_NEEDS_REVIEW` (PDF tanpa text layer, lihat FR-01) dan `FAILED` (ekstraksi gagal).

---

## 6. Kebutuhan Fungsional

FR-01..FR-09 = Modul B (verifikasi cetakan SIPD). FR-10..FR-20 = Modul A (PRA-RKA).

### FR-01 Unggah dokumen

- Menerima PDF ≤ 25 MB; deteksi otomatis apakah ada text layer.
- Hitung SHA-256, simpan file asli (immutable), tolak duplikat dengan peringatan.
- Metadata wajib: tahun anggaran dan jenis dokumen `DPA` (DPA/Perubahan DPA/DPPA) atau `RKA`; jenis menentukan profil ekstraksi dan divalidasi terhadap isi berkas (D22).

**AC**: file tanpa text layer → status `EXTRACTED_NEEDS_REVIEW` + pesan "dokumen scan, akurasi ekstraksi tidak dijamin".

### FR-02 Ekstraksi terstruktur

- Ekstrak: nomor dokumen, urusan, bidang, program, kegiatan, sub kegiatan, organisasi/unit, sumber dana, lokasi, waktu, alokasi tahun-1/tahun/tahun+1, tanggal dokumen.
- Ekstrak tabel indikator (capaian, masukan, keluaran, hasil) sebelum/setelah.
- Ekstrak baris belanja: kode rekening, uraian, koefisien, satuan, harga, PPN, jumlah, nilai sebelum/setelah, selisih.
- Ekstrak rekap per sub kegiatan/SKPD dan rencana realisasi bulanan.
- Simpan `page_number` + `row_index` untuk setiap nilai (traceability).

**AC**: semua kode 6 segmen di dokumen berhasil diparse; total halaman diproses; nilai rupiah tersimpan sebagai integer.

### FR-03 Pencocokan master

- Cocokkan kode sub-kegiatan, kode rekening, sumber dana, dan organisasi ke master sesuai **tanggal dokumen** (dan tanggal acuan verifikasi, lihat VR-02/VR-21).
- Kode rekening dicocokkan dalam **format kanonis** (lebar segmen `1.1.2.2.3.5`, D15); dokumen dan lampiran lama yang memakai lebar `2/4` atau tanpa padding dinormalisasi lebih dulu.
- Bedakan hasil: `VALID`, `TIDAK_DITEMUKAN`, `NONAKTIF`, `KONFLIK`, `NOMENKLATUR_BERBEDA`.
  - `KONFLIK`: kode tercantum aktif di lampiran pemutakhiran **dan** di lampiran penonaktifan pada dokumen regulasi yang sama (D14).

**AC**:

- Kode berstatus `nonaktif` pada tanggal acuan **selalu** menghasilkan temuan `ERROR`.
- Kode berstatus `konflik` **selalu** menghasilkan temuan `WARNING` dengan kedua rujukan halaman (pemutakhiran + penonaktifan) dan pesan "perlu konfirmasi BPKAD"; tidak boleh lolos tanpa temuan.

### FR-04 Rule engine

- Aturan bersifat deklaratif, ber-versi, dan dapat diaktifkan/nonaktifkan oleh admin.
- Setiap temuan menyimpan: rule_id, severity, pesan, nilai diharapkan, nilai aktual, rujukan regulasi (bagian + halaman), lokasi baris.
- Kamus (salah ketik, kata kunci uraian tidak lazim, objek jasa pihak ketiga) disimpan sebagai data yang dapat diubah admin, bukan di kode (prototipe: `data/rules/kamus.json`).
- Setiap hasil validasi mencatat **cakupan rule**: rule mana yang dievaluasi dan alasan bila tidak (mis. VR-20 tanpa data riwayat).

### FR-05 Review & keputusan

- Status temuan: `OPEN` (awal), lalu verifikator menandai: `ACCEPT` (temuan valid), `OVERRIDE` (diabaikan), `FALSE_POSITIVE`.
- Wajib catatan untuk `OVERRIDE` dan `FALSE_POSITIVE`.
- Skor kepatuhan dihitung ulang setelah review (hanya temuan `OPEN`/`ACCEPT` yang mengurangi skor, §7.6).

### FR-06 Laporan

- Ringkasan: jumlah temuan per severity, skor kepatuhan, daftar kode nonaktif/konflik yang dipakai, jumlah temuan yang bersandar pada master `provisional`.
- Detail: tabel temuan dengan tautan ke baris dokumen.
- Ekspor Excel (semua temuan) dan PDF (ringkasan + detail terpilih).

### FR-07 Manajemen master regulasi

**FR-07a Ingest & scope manifest**

- Sistem menyimpan daftar dokumen regulasi + SHA-256 + tanggal berlaku.
- Setiap dokumen memiliki _scope manifest_: bagian (C/G/H/J/penonaktifan) + rentang halaman + level (kab/kota/all) + **sifat** (`snapshot`/`diff`).
- Ekstraksi **hanya** membaca halaman dalam manifest; **tidak ada split/pemotongan PDF**.
- Halaman rujukan yang disimpan adalah **halaman asli** dokumen.

**FR-07b Ekstraksi & konsolidasi**

- Ekstraksi tabel berbasis koordinat (bukan teks linier).
  - **C**: 5 kolom — kode | nomenklatur | kinerja | indikator | satuan. Level (urusan, bidang, program, kegiatan, sub kegiatan) diturunkan dari jumlah segmen kode.
  - **G/H/J**: kolom kode per segmen + uraian (G juga flag); kode digabung dari segmen.
  - Sel kode yang diawali petik (sisa format teks Excel, mis. `'00001`) dibersihkan.
- Untuk setiap baris disimpan: `kode`, `uraian`, `kinerja`, `indikator`, `satuan`, `status`, `versi_regulasi`, `sumber_halaman`, `halaman_penonaktifan`, `bukti_status`, `kode_sumber` (kode apa adanya di sumber bila berbeda dari kanonis), `confidence`.
- Konsolidasi: base 2021 → patch 2023 → 2024 → 2025 → 2026, **versi terbaru menang**; kode pada daftar penonaktifan ditandai `nonaktif` dan tidak dihapus.
- **Sifat sumber ditetapkan per dokumen × bagian di manifest** dan harus dihormati:
  - `snapshot` — dokumen memuat daftar lengkap; kode yang absen dari snapshot berikutnya = nonaktif (bukti `PENONAKTIFAN_*` dicatat bila ada; bila tidak, `bukti_status = tidak_tercantum_snapshot_berikut`). Berlaku untuk base 2021 semua bagian, **C** dan **G** pada setiap perubahan, serta H 2024.
  - `diff` — dokumen hanya memuat baris baru/berubah; absen bukan bukti nonaktif; hanya `PENONAKTIFAN_H`/`PENONAKTIFAN_K` eksplisit yang menonaktifkan. Berlaku untuk **H** dan **J** pada perubahan lainnya.
- Daftar penonaktifan bersifat **kumulatif** (tahun berikutnya mengulang entri lama); bukti diambil dari kemunculan pertama setelah snapshot terakhir kode tersebut.
- `PENONAKTIFAN_K` memuat rekening semua akun; hanya akun **4/5/6** yang diterapkan ke master J (akun 1/2/7/8 milik neraca/LO, Fase 2).
- Kode yang aktif di snapshot terbaru sekaligus tercantum di penonaktifan dokumen yang sama diberi status **`konflik`** (D14), bukan dipilih salah satu.
- Kunci baris G = `kode + flag + uraian`; kolom urusan G berasal dari sel gabungan yang tidak andal sehingga tidak dipakai sebagai kunci maupun keluaran.
- **Hierarki** urusan/bidang/program/kegiatan dibangun dari snapshot C ke `master_hierarki`, dengan pemeriksaan integritas: setiap kode aktif harus memiliki induk aktif.
- Setiap perubahan menyimpan riwayat (`berlaku_mulai`, `berlaku_sampai`, `versi_regulasi`).

**FR-07c Validasi BPKAD**

- Setiap baris master punya `status_validasi`: `provisional | verified | rejected`, plus `verified_by`, `verified_at`, `catatan`.
- Sistem menghasilkan **paket uji** per batch: (a) Excel baris sampel + kolom penilaian (Setuju / Tidak setuju / Koreksi), (b) PDF berisi hanya halaman sumber baris sampel. Paket dibuat per bagian: C, C-hierarki, G, H, J.
- Strategi sampel: 100% baris ber-`confidence` rendah/anomali (termasuk `konflik`), 100% kode penonaktifan terbaru, acak 2% per bagian (min. 100 baris).
- Hasil penilaian diimpor kembali dari Excel paket uji: Setuju → `verified`; Tidak setuju → `rejected`; Koreksi → nilai dikoreksi + `verified`, nilai lama disimpan di riwayat.
- Pemakaian oleh rule engine (D17):
  - baris `verified` dan `provisional` dipakai; baris `rejected` tidak dipakai (diganti koreksi BPKAD bila ada);
  - temuan yang bersandar pada baris `provisional` diberi penanda `master_provisional = true` dan dihitung di ringkasan laporan, **bukan** temuan INFO terpisah (mencegah banjir INFO selama master belum divalidasi).

**FR-07d Banding versi**

- Admin dapat membandingkan dua versi master (diff: ditambah/diubah/dinonaktifkan).

### FR-08 Riwayat & audit

- Riwayat dokumen per SKPD/tahun, log aksi pengguna, versi aturan yang dipakai saat validasi.

### FR-09 Dashboard (Fase 2)

- Rekap kepatuhan per SKPD, tren temuan, kode bermasalah terbanyak.

### FR-10 Data SKPD & pegawai ✅

- **SKPD** mengikuti daftar SKPD SIPD (`tools/impor_skpd_sipd.py`, Excel "<kode> <nama>"): kode & nama resmi, ID lama dipertahankan, SKPD yang tidak ada di SIPD dinonaktifkan; selanjutnya dikelola admin (D43, D49).
- **Pegawai tidak disalin lagi** (`tools/sinkron_siaptuba.py` dihapus, D49): saat admin menambah akun, data pegawai dicari langsung ke tabel `profiles` SIAPTUBA berdasarkan NIP (`SIAPTUBA_DB_URL`, hanya SELECT) untuk mengisi nama bergelar, jabatan, dan SKPD. Akun ditautkan ke `users.id` SIAPTUBA (`users.siaptuba_id`, penerima notifikasi) saat disimpan admin atau otomatis saat pengguna masuk. Bila SIAPTUBA tidak dapat dihubungi, data diisi manual dan tautan dicoba lagi saat masuk berikutnya.
- Tabel `pegawai` lama (berisi data dummy) hanya dipakai untuk PRA-RKA lama yang memilih penanda tangan dari daftar pegawai.

### FR-11 Penyusunan PRA-RKA ✅

- Satu PRA-RKA per (tahun, SKPD, sub kegiatan); duplikat ditolak.
- **Dropdown hanya untuk data Kepmendagri** (D28):
  - sub kegiatan aktif pada **bidang urusan SKPD** (dari kode SKPD) + sub kegiatan penunjang lintas urusan `X.XX` yang dikonkretkan ke bidang utama SKPD (mis. `X.XX.01.2.02.0001` → `2.16.01.2.02.0001`); hierarki urusan..kegiatan terisi otomatis dan disimpan sebagai snapshot;
  - sumber pendanaan (Lampiran I.H, level rincian ke bawah);
  - kode rekening belanja (Lampiran I.J, akun 5, sub rincian objek, aktif); bila kata kunci tidak menemukan apa pun, tombol **Cari dengan AI** mencari berdasarkan makna (D53);
  - indikator keluaran sub kegiatan & satuannya **terkunci**; SKPD hanya mengisi angka target.
- **Input manual** (sampai data resminya tersedia): lokasi, kelompok sasaran, alokasi tahun-1 & prakiraan maju, capaian program & hasil (Renstra/Renja), uraian/spesifikasi/satuan/harga item (SSH), kelompok `[#]`/sub-kelompok `[-]`.
- Penandatangan dipilih dari pegawai SKPD (data SIAPTUBA).
- Koefisien majemuk hingga 4 faktor (mis. 2 Orang × 6 Bulan); PPN 0/11/12%; jumlah = volume × harga × (1 + PPN) dan total **dihitung ulang di server**; nilai dari browser tidak dipercaya.
- Simpan mempertahankan ID baris rincian agar catatan pemeriksa per baris tetap tertaut.
- **Saran AI per kolom teks** (D51, opsional): tombol ✨ pada lokasi, kelompok sasaran, capaian program, hasil, keterangan, dan setiap baris rincian setelah kode rekening dipilih. Asisten memberi 3 usulan berdasarkan sub kegiatan (kinerja, indikator), sumber dana, waktu, rekening (uraian & keterangan Kepmendagri), dan isian lain; pengguna memilih lalu masih dapat menyunting. Angka (alokasi, harga, volume) tidak diusulkan.

### FR-12 Pra-cek PRA-RKA ✅

- Dijalankan worker (antrean kolom `pracek_status`), memakai `verify_dppa.validate()` atas data terstruktur (`tools/pra_rka_doc.py` membentuk struktur yang sama dengan hasil ekstraksi) ditambah rule kelengkapan **KLP** (§7.1).
- Hasil hanya ditulis bila isian tidak diubah selama diproses; pra-cek yang terhenti dikembalikan ke antrean saat worker start.
- **AC**: tombol Ajukan hanya aktif bila isian tersimpan, pra-cek `SELESAI`, dan tidak ada Error.

### FR-13 Alur persetujuan ✅

- Alur (D44): operator bidang **Ajukan** → `DIAJUKAN_KABID` → Kepala Bidang setujui → `DIAJUKAN_KADIS` → Kepala SKPD setujui → `DIAJUKAN_BAPPERIDA` → BAPPERIDA setujui → `DIAJUKAN_BPKAD` → BPKAD setujui → `DISETUJUI`. Satu per satu, **tanpa pengajuan bulk**. PRA-RKA lama tanpa bidang diajukan langsung ke Kepala SKPD.
- **Kepala Bidang ikut menyusun** (D55), untuk bidang tanpa operator maupun yang punya operator: membuat, mengubah (Draft, Perlu revisi, Menunggu Kepala Bidang), mengajukan, menghapus Draft, dan mengunggah cetakan SIPD. Pengajuan oleh Kepala Bidang langsung ke `DIAJUKAN_KADIS` dan wajib tanda tangan, yang disimpan sebagai tanda tangan tahap Kepala Bidang terikat hash versi yang diajukan. Perubahan Kepala Bidang atas PRA-RKA yang disusun/diajukan operator tercatat di riwayat; persetujuan atas isian yang diubah mensyaratkan pra-cek bersih dan membuat versi baru. Notifikasi pengembalian dan persetujuan untuk bidang dikirim ke operator dan Kepala Bidang.
- Tahap Kepala Bidang hanya dapat diputuskan Kepala Bidang di bidang yang sama, tahap Kepala SKPD hanya oleh Kepala SKPD di SKPD yang sama (admin tidak menggantikan persetujuan internal SKPD). BAPPERIDA/BPKAD hanya pada tahapnya (admin dapat).
- Ajukan ditolak bila bidang belum punya akun Kepala Bidang aktif atau SKPD belum punya akun Kepala SKPD aktif.
- **Kepala SKPD** dapat mengubah isian PRA-RKA bidang saat Draft, Perlu revisi, atau Menunggu Kepala SKPD (bukan saat di Kepala Bidang); setiap perubahan tercatat di riwayat ("Diubah"). Setujui oleh Kepala SKPD mensyaratkan pra-cek bersih atas isian terakhir; bila isian berbeda dari versi yang diajukan, dibuat versi baru dan tanda tangannya mengikat versi itu (tanda tangan Kepala Bidang tetap terikat versi yang ia setujui). Kepala SKPD dapat **menghapus** PRA-RKA bidang selama Draft/Perlu revisi/di Kepala Bidang/Menunggu Kepala SKPD, dengan alasan (D48).
- Kembalikan (dari tahap mana pun) wajib disertai catatan umum (≥ 5 karakter) atau catatan per bagian/baris (`umum`, `header`, `indikator`, `rincian:<id>`); catatan ditampilkan di bagian yang dikomentari bersama nama tahapnya.
- PRA-RKA yang dikembalikan **selalu** diajukan ulang melalui Kepala Bidang dan Kepala SKPD; setelah disetujui Kepala SKPD, PRA-RKA kembali ke pemeriksa yang terakhir mengembalikannya (BPKAD bila pengembalian terakhir dari BPKAD, selain itu BAPPERIDA; D33).
- BAPPERIDA/BPKAD melihat PRA-RKA sejak pertama kali diteruskan Kepala SKPD (`sampai_pemeriksa_at`); draft dan tahap internal SKPD tidak tampil bagi mereka.
- Setiap pengajuan menaikkan versi dan menyimpan snapshot isian (`pra_rka_versi`); setiap aksi tercatat di riwayat dan audit log. PRA-RKA yang disetujui terkunci.

### FR-14 Akses per peran ✅

- Operator hanya melihat & mengubah PRA-RKA **bidangnya** (Draft/Revisi), demikian pula Kepala Bidang (ditambah Menunggu Kepala Bidang; D55); Kepala Bidang melihat PRA-RKA bidangnya; Kepala SKPD melihat seluruh bidang SKPD-nya (D42). PRA-RKA yang dibuat sebelum ada bidang terlihat oleh pembuatnya dan Kepala SKPD. Pemeriksa melihat PRA-RKA yang sudah diajukan. Modul B hanya untuk admin & BPKAD.
- Satu sub kegiatan tetap satu PRA-RKA per SKPD; bidang lain yang mencoba membuatnya mendapat pesan bidang penyusunnya tanpa akses ke isinya.
- Halaman di luar wewenang → 404; API → 401/403 JSON; body bukan JSON → 400.

### FR-21 Akun lokal & manajemen pengguna ✅

- Login NIP + kata sandi (`/auth/masuk`); hash scrypt (`web/src/lib/sandi.ts`, format sama dengan `tools/pengguna.py`). Pesan gagal tidak membedakan NIP tidak terdaftar, sandi salah, atau akun nonaktif.
- 5 kali gagal → akun terkunci 15 menit (tercatat di audit log); pembatas per alamat IP. Kata sandi minimal 10 karakter, memuat huruf dan angka, tidak memuat NIP.
- Admin (`/admin/pengguna`) membuat akun (nama & jabatan dapat diambil dari data pegawai), mengubah peran/SKPD/bidang, menonaktifkan, dan mereset sandi (sekaligus membuka kunci). Kata sandi sementara ditampilkan sekali dan wajib diganti saat masuk (`/akun/sandi`).
- Ganti/reset sandi dan penonaktifan langsung mengakhiri sesi yang berjalan (`users.sandi_diubah_at`).
- Admin pertama dibuat dari server: `tools/pengguna.py buat --nip … --nama … --peran admin`.
- SKPD & bidang (`/admin/skpd`): tambah/ubah SKPD (kode format SIPD), tambah/ubah/nonaktifkan bidang; bidang yang sudah dipakai akun atau PRA-RKA tidak dapat dihapus.
- **Kepala SKPD mengelola bidang SKPD-nya sendiri** (menu Bidang, `/bidang`): tambah, ganti nama, nonaktifkan, hapus; melihat akun aktif per bidang. SKPD diambil dari akun (isian form diabaikan), bidang SKPD lain diperlakukan tidak ada (D47). Admin tetap dapat mengelola bidang semua SKPD.
- **Kepala SKPD mengelola akun Operator SKPD dan Kepala Bidang di SKPD-nya** (menu Pengguna, `/pengguna-skpd`; D54): tambah, ubah peran/bidang/nama/jabatan, nonaktifkan/aktifkan kembali, dan reset sandi. SKPD diambil dari akun; akun Kepala SKPD, BAPPERIDA, BPKAD, admin, akun sendiri, dan akun SKPD lain tidak dapat diubah. Akun tidak dihapus, hanya dinonaktifkan. NIP yang menurut SIAPTUBA tercatat sebagai pegawai SKPD lain ditolak; bila NIP tidak ditemukan, unitnya tidak dapat dipetakan, atau SIAPTUBA tidak dapat dihubungi, akun tetap dapat dibuat dengan peringatan. Setiap perubahan tercatat di audit log (`oleh: kepala_skpd`).
- Identitas penanda tangan diambil dari akun (nama, NIP, jabatan), dilengkapi data pegawai bila NIP-nya ada; penerima notifikasi SIAPTUBA dipetakan lewat NIP → `pegawai.siaptuba_user_id`.

### FR-15 Cetak & ekspor PRA-RKA untuk input SIPD ✅

- `/cetak/pra-rka/<id>` mengikuti cetakan **Cetak RKA Rincian Belanja SIPD versi murni** (D38): kotak judul & "Formulir PRA-RKA-BELANJA SKPD", kepala berbingkai (urusan s.d. alokasi tahun −1/berjalan/+1), indikator satu set (Capaian/Masukan/Keluaran/Hasil), rincian per rekening berjenjang dengan `[ # ]` kelompok + "Sumber Dana :", `[ - ]` sub kelompok, kolom Koefisien/Satuan/Harga (Rp)/PPN/Jumlah (Rp), "Jumlah Anggaran Sub Kegiatan :", blok tanda tangan Kepala SKPD, Pembahasan/Tanggal/Catatan, dan tabel **Pemeriksa PRA-RKA** (BAPPERIDA, BPKAD) beserta tanda tangannya. A4 tegak, kepala tabel berulang per halaman, tanda air "PRA-RKA" (atau "DRAF PRA-RKA" sebelum disetujui), kaki halaman memuat versi & SHA-256 isian.
- Ekspor Excel (`/api/pra-rka/<id>/ekspor`) dengan rumus jumlah item `=ROUND(volume*harga*(1+PPN),0)` seperti kertas kerja contoh BPKAD.
- Koefisien ditulis gaya SIPD ("12 Orang / Kali"); satuan gabungan memakai pemisah " / ".

### FR-16 Pencocokan cetakan SIPD dengan PRA-RKA disetujui ✅

- **Operator SKPD** mengunggah PDF Cetak RKA Rincian Belanja dari SIPD untuk PRA-RKA berstatus Disetujui (satu proses berjalan per PRA-RKA; riwayat unggahan disimpan).
- Worker mengekstrak dengan profil RKA (mendukung **RKA murni**: satu set Rincian Perhitungan dan indikator; tanda air diabaikan) lalu `tools/cocok_sipd.py` membandingkan: kode sub kegiatan & unit (E), total (E), rekening sub rincian objek (E), setiap item dipasangkan per (rekening, uraian, spesifikasi) lalu dibandingkan volume, satuan, harga, PPN, jumlah (E), item hilang/tambahan (E); sumber dana & teks indikator (W).
- Hasil `SESUAI` (tanpa E) atau `TIDAK_SESUAI` beserta tabel selisih PRA-RKA vs SIPD; cetakan yang tidak terbaca utuh → `GAGAL` dengan alasan. Notifikasi ke operator, dan ke BPKAD bila berbeda.
- Diuji dengan cetakan PRA-RKA (tata letak identik SIPD murni) → SESUAI; korpus RKA/DPA nyata tetap 31/31. Perlu dikonfirmasi ulang dengan cetakan SIPD murni TA 2027 asli saat tersedia.

### FR-17 Pagu SKPD ✅ (indikator Renja: P3)

- **BAPPERIDA** menetapkan pagu per SKPD per tahun (`/pagu`, semua SKPD dalam satu tabel, dengan catatan dasar penetapan; kolom PRA-RKA diteruskan, dalam proses SKPD, sisa); perubahan tercatat di audit log (nilai sebelum & sesudah). Pagu SKPD yang sudah dipakai PRA-RKA tidak dapat dikosongkan; bila diturunkan di bawah yang sudah diteruskan, tetap disimpan dengan peringatan.
- Bidang dapat **membuat** PRA-RKA setelah pagu SKPD ditetapkan, **tanpa pembagian pagu per bidang** (D48).
- **Angka pagu di lingkungan SKPD hanya terlihat Kepala SKPD** (`/pagu-skpd`, beranda, ringkasan PRA-RKA): pagu, sudah diteruskan (mengikat pagu), dalam proses SKPD, sisa, pemakaian per bidang, peringatan bila diteruskan + dalam proses melebihi pagu. Operator & Kepala Bidang tidak melihat angka pagu; BAPPERIDA, BPKAD, admin tetap melihat.
- Batas: **persetujuan Kepala SKPD** ditolak bila total PRA-RKA yang sudah diteruskan ke pemeriksa ditambah PRA-RKA ini melebihi pagu SKPD. Total di bawah pagu diperbolehkan.
- Rule pra-cek **PAGU** (Error, tanpa angka): pagu SKPD belum ditetapkan.
- Rule pra-cek **PND** (Error): sumber dana pajak daerah yang ditandai (Opsen PKB, Pajak Air Tanah, PBJT-Tenaga Listrik, Pajak Rokok, Bagi Hasil Pajak Rokok) hanya untuk sub kegiatan di daftar penandaannya; untuk (Bagi Hasil) Pajak Rokok, rincian di rekening iuran JKN juga sah. Satu arah: sumber dana tidak dikunci dari sub kegiatan (D50). Master `master_penandaan` diimpor `tools/impor_penandaan.py` dari PDF lampiran Pedoman APBD 2027.
- Belum: impor pagu dari Excel; indikator capaian program & hasil dari data Renstra/Renja (menggantikan input manual, P3).

### FR-18 Standar harga (P6)

- Impor SSH/SBU/HSPK/ASB (format ekspor SIPD) per tahun; item belanja dipilih dari standar harga beserta satuan, harga, dan rekening yang boleh dipakai (menggantikan input manual).
- Item di luar SSH boleh diusulkan SKPD dengan penanda "usulan non-SSH"; BPKAD memutuskan saat pemeriksaan (D40).

### FR-19 Tanda tangan persetujuan ✅

- **Setujui** pada setiap tahap (Kepala Bidang, Kepala SKPD, BAPPERIDA, BPKAD) wajib tanda tangan pejabat/pemeriksa yang bertindak; **Ajukan** oleh operator dan **Kembalikan** tanpa tanda tangan (D44 menggantikan D35: operator tidak lagi membubuhkan tanda tangan Kepala SKPD).
- Disimpan di `pra_rka_tanda_tangan`: PNG, SHA-256 gambar, nama/NIP/jabatan penandatangan, akun perekam, tahap (`KEPALA_BIDANG`, `KEPALA_SKPD`, `BAPPERIDA`, `BPKAD`; `SKPD` = pengajuan alur lama), versi, dan **SHA-256 snapshot versi** yang ditandatangani (JSON kanonik). Identitas dari akun (nama, NIP, jabatan), dilengkapi data pegawai bila NIP-nya ada.
- Cetakan RKA: blok penanda tangan = tanda tangan **Kepala SKPD** saat menyetujui (sebelumnya: nama akun Kepala SKPD tanpa tanda tangan); tabel Pemeriksa PRA-RKA memuat Kepala Bidang, BAPPERIDA, BPKAD. Penanda tangan tidak lagi dipilih operator di form.
- **Tanda tangan QR (D56)**, menggantikan goresan kanvas: penanda tangan mencentang pernyataan persetujuan, lalu server membuat QR berisi tautan verifikasi `${APP_URL}/v/<id>` (id UUID acak) dan menyimpannya sebagai PNG di kolom yang sama. Cetakan menampilkan QR (±25 mm untuk Kepala SKPD, ±16 mm di tabel pemeriksa) beserta waktu tanda tangan. Tanda tangan kanvas lama tetap tampil apa adanya.
- **Halaman verifikasi `/v/<id>`** wajib login (setelah login pengguna kembali ke halaman verifikasi): menampilkan sah/tidak, nama, NIP, jabatan, tahap, waktu (WIB, detik), SKPD, sub kegiatan, versi yang ditandatangani dibanding versi terkini, dan hash isian. Keabsahan dicek ulang dari SHA-256 snapshot versi dan SHA-256 gambar; nilai anggaran tidak ditampilkan. Setiap pembukaan dicatat di audit log (`verifikasi_ttd`).
- Gambar dilayani rute ber-otorisasi (`bisaLihat`), tampil di riwayat (dengan tautan verifikasi) dan cetakan.
- Ini tanda tangan elektronik **tidak tersertifikasi**; TTE BSrE dapat menggantikannya kemudian (D36).

### FR-20 Notifikasi ✅

- Peristiwa → penerima: diajukan → pemeriksa tahap tujuan; disetujui BAPPERIDA → BPKAD (+ info operator); dikembalikan → operator SKPD; disetujui BPKAD → operator; hasil pencocokan → operator (+ BPKAD bila berbeda).
- Ditulis ke `notifikasi_outbox` dalam transaksi yang sama dengan aksi; worker mengirim ke SIAPTUBA `POST /api/integrasi/verifikasi-rka/notifikasi` (HMAC SHA-256 header `X-Signature`, `dikirim_at` ±10 menit, `event_id` idempoten per penerima), percobaan ulang bertahap (30 dtk dobel, maks 10). SIAPTUBA mencatat ke tabel `notifications` lalu mengirim push FCM setelah respons (D37).
- Penerima = akun dengan `siaptuba_id` (login SSO); akun dev dilewati (status `DILEWATI`).

---

## 7. Aturan Verifikasi (Ruleset)

Severity: **E** = Error (wajib diperbaiki), **W** = Warning (perlu justifikasi), **I** = Info.

### 7.1 Kodefikasi & nomenklatur

| ID    | Aturan                                                                                                                                                 | Severity | Rujukan                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ----------------------------------- |
| VR-01 | Kode sub-kegiatan harus ada di master yang berlaku pada tanggal dokumen                                                                                | E        | Lampiran I.B/I.C                    |
| VR-02 | Kode sub-kegiatan tidak boleh termasuk daftar penonaktifan yang berlaku. Sertakan kode pengganti bila dapat ditentukan. Status `konflik` → **W**       | E / W    | Lampiran II.B/II.C + Diktum KEEMPAT |
| VR-03 | Nomenklatur sub-kegiatan harus identik dengan master (setelah normalisasi spasi, tanda baca, kapitalisasi)                                             | E        | Lampiran I.B/I.C                    |
| VR-04 | Hierarki kode konsisten: urusan→bidang→program→kegiatan→sub kegiatan (tidak boleh lintas program); kode dan nomenklatur induk sesuai `master_hierarki` | E        | Lampiran I.B/I.C                    |
| VR-05 | Kode rekening harus ada di master rekening anggaran, aktif, dan berjenis belanja (akun 5) untuk baris belanja                                          | E        | Lampiran I.J                        |
| VR-06 | Nomenklatur rekening sesuai master; uraian/spesifikasi item bebas salah ketik menurut kamus (mis. "Bussines")                                          | W        | Lampiran I.J; kamus internal        |
| VR-07 | Sumber dana harus ada di master sumber pendanaan dan konsisten antara header dan rincian                                                               | E        | Lampiran I.H                        |
| ORG   | Nama organisasi/unit sesuai nomenklatur perangkat daerah (termasuk gabungan urusan)                                                                    | I        | Lampiran I.G                        |
| KLP   | **Khusus PRA-RKA**: rincian belanja, sumber pendanaan, target keluaran, dan harga item wajib terisi (E); penandatangan dan lokasi dianjurkan (W)       | E / W    | Kelengkapan isian                   |

> Pada pra-cek PRA-RKA, VR-13 (sebelum/sesudah), VR-14 & VR-19 (rencana realisasi), dan VR-21 (tanggal dokumen) tidak berlaku dan dicatat di cakupan rule; tanggal acuan = tanggal pra-cek.

> VR-02 dan tanggal: status master dievaluasi pada **tanggal acuan** verifikasi. Bila kode masih aktif pada **tanggal dokumen**, pesan VR-02 menjelaskan bahwa dokumen disusun sebelum penonaktifan berlaku dan wajib disesuaikan pada pergeseran/perubahan berikutnya (Diktum KEEMPAT huruf b). Severity untuk kasus ini tetap **E** (D16).

### 7.2 Kinerja & indikator

| ID    | Aturan                                                                                                                       | Severity | Rujukan          |
| ----- | ---------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------- |
| VR-08 | Indikator, tolak ukur, dan satuan sub-kegiatan sesuai master; indikator identik dengan sub-kegiatan lain → sarankan kode itu | W        | Lampiran I.B/I.C |
| VR-09 | Indikator capaian/masukan/keluaran/hasil terisi; target tidak kosong                                                         | W        | Format DPPA      |
| VR-10 | Satuan target konsisten dengan satuan indikator (mis. "Layanan", "Persen", "Dokumen")                                        | W        | Lampiran I.B/I.C |

### 7.3 Konsistensi & aritmatika

| ID    | Aturan                                                                                                                                   | Severity | Rujukan     |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------- |
| VR-11 | `jumlah = koefisien × harga × (1 + PPN)` untuk setiap baris                                                                              | E        | Format DPPA |
| VR-12 | Jumlah baris = nilai rekening = total sub kegiatan = alokasi tahun di header = target indikator masukan; total sub kegiatan = total SKPD | E        | Format DPPA |
| VR-13 | Kolom sebelum/setelah: `selisih = setelah − sebelum` dan total bertambah/berkurang konsisten                                             | E        | Format DPPA |
| VR-14 | Rekap rencana realisasi bulanan = total alokasi                                                                                          | E        | Format DPPA |
| VR-15 | Tidak ada baris duplikat (kode + uraian + nilai identik)                                                                                 | W        | —           |

### 7.4 Kewajaran substansi (soft rules)

| ID    | Aturan                                                                                                                           | Severity | Rujukan               |
| ----- | -------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------- |
| VR-16 | Spesifikasi item wajib ada dan tidak sekadar mengulang uraian; dikecualikan belanja pegawai/hibah/bansos, barang = Info (D24)    | W / I    | Format DPPA           |
| VR-17 | PPN 0% pada jasa pihak ketiga yang objek PPN (SSH belum termasuk PPN; rekening bukan objek PPN dikecualikan, D24)                | W        | Ketentuan perpajakan  |
| VR-18 | Uraian item tidak lazim untuk objek belanja (mis. langganan AI pada "Jasa Konversi Aplikasi") — berbasis kamus/daftar kata kunci | W        | Kamus internal        |
| VR-19 | Realisasi 100% pada satu bulan untuk belanja jasa 12 bulan → indikasi perencanaan kas tidak wajar                                | I        | Praktik baik          |
| VR-20 | Nilai "Alokasi Tahun-1" = 0 padahal ada realisasi/riwayat (membutuhkan data riwayat anggaran; belum dievaluasi di prototipe)     | I        | Format DPPA           |
| VR-21 | Dokumen disusun **pada/setelah** tanggal penonaktifan tetapi masih memakai kode lama                                             | E        | Diktum KEEMPAT/KEENAM |

> VR-06, VR-17, dan VR-18 menggunakan kamus yang dapat diperluas admin (contoh awal kata kunci VR-18: `chatgpt`, `openai`, `langganan ai`, `netflix`, `spotify`).

### 7.5 Penanda pada temuan

- `master_provisional` — temuan bersandar pada baris master yang belum divalidasi BPKAD (FR-07c).
- Rujukan regulasi selalu memuat nomor Kepmendagri + halaman asli; untuk `konflik`, kedua halaman.

### 7.6 Skor kepatuhan

Rumus yang dipakai selama uji coba (D19, D24):

```
skor = max(0, 100 − 20·E − Σ_rule min(5·W_rule, 15) − Σ_rule min(1·I_rule, 3))
```

Hanya temuan berstatus `OPEN` atau `ACCEPT` yang dihitung. Batas per rule mencegah rule yang dinilai per item (mis. VR-16, VR-17) menenggelamkan skor; semua temuan tetap tercantum di daftar.

---

## 8. Data Model (konseptual)

```
regulation (id, nomor, judul, tanggal_ditetapkan, berlaku_mulai, file_pdf, hash, urutan[0..4])
regulation_scope (id, regulation_id, bagian[C|G|H|J|PENONAKTIFAN_C|_H|_K],
                  halaman_awal, halaman_akhir, level[kabkota|all], sifat[snapshot|diff])

-- kolom bersama semua tabel master_* (selanjutnya disebut <status>):
--   status[aktif|nonaktif|konflik], versi_regulasi, versi_terakhir_aktif,
--   berlaku_mulai, berlaku_sampai, sumber_dokumen, sumber_halaman,
--   halaman_penonaktifan, bukti_status, confidence,
--   status_validasi[provisional|verified|rejected], verified_by, verified_at, catatan
master_subkegiatan (id, kode, level, uraian, normalized, kinerja, indikator, satuan,
                    kode_lama, kode_pengganti, wildcard, <status>)
master_hierarki    (id, kode, level[urusan|bidang|program|kegiatan], uraian, induk, wildcard, <status>)
master_organisasi  (id, kode, kode_1..kode_6, level, uraian, flag, <status>)
master_rekening    (id, kode, kode_sumber, akun, kelompok, jenis, objek, rincian, sub,
                    level, uraian, tahun_penonaktifan, <status>)
master_sumber_dana (id, kode, kode_sumber, level, uraian, tahun_penonaktifan, <status>)
master_history     (id, bagian, kode, regulation_id, uraian, kinerja, indikator, satuan,
                    halaman, confidence)          -- satu baris per kemunculan di sumber
master_penonaktifan(id, bagian, kode, regulation_id, uraian, tahun, halaman, confidence)
master_review      (id, bagian, kode, batch, penilaian[setuju|tidak_setuju|koreksi],
                    nilai_koreksi, penilai, dinilai_at)

rule (id, rule_id, versi, severity_default, aktif, parameter_json)
kamus (id, jenis[salah_ketik|uraian_tidak_lazim|objek_jasa_pihak_ketiga], kunci, nilai, aktif)

document (id, jenis, tahun_anggaran, nomor, tanggal, tanggal_acuan, skpd, file_path, hash,
          status, uploaded_by, created_at, rule_version, skor, cakupan_rule_json)
document_indicator (id, document_id, level[capaian|masukan|keluaran|hasil],
                    indikator, tolak_ukur_sebelum, target_sebelum,
                    tolak_ukur_setelah, target_setelah)
document_line (id, document_id, page, row_index, kode_subkegiatan, kode_rekening,
               uraian, spesifikasi, volume, satuan, harga, ppn_persen,
               jumlah_sebelum, jumlah_setelah, selisih, sumber_dana)
document_total (id, document_id, level, label, nilai)
document_realisasi (id, document_id, bulan, nilai)
finding (id, document_id, document_line_id, rule_id, severity, message,
         expected, actual, ref_regulation, ref_page, master_provisional,
         status[OPEN|ACCEPT|OVERRIDE|FALSE_POSITIVE], note, reviewed_by, reviewed_at)
audit_log (id, actor, action, entity, entity_id, payload, created_at)

-- Modul A (PRA-RKA)
users (id, siaptuba_id, nama, email, opd_id, opd_nama,
       role[admin|operator_skpd|verifikator_bapperida|verifikator_bpkad|none], skpd_id, ...)
skpd (id = bpkad_skpds.id, opd_id_source, kode, kode_dummy, nama, singkatan, status, urutan, sinkron_at)
pegawai (nip, nama, nama_lengkap, jabatan, pangkat, golongan, skpd_id, dummy, sinkron_at)
pra_rka (id, tahun, skpd_id, sub_kegiatan_kode, hierarki_json, sumber_dana_kode, lokasi,
         waktu_mulai, waktu_selesai, kelompok_sasaran, alokasi_sebelum, alokasi_berikut,
         capaian_tolok_ukur, capaian_target, keluaran_tolok_ukur, keluaran_satuan, keluaran_target,
         hasil_tolok_ukur, hasil_target, keterangan, penandatangan_nip, total_anggaran,
         status[DRAFT|DIAJUKAN_BAPPERIDA|DIAJUKAN_BPKAD|REVISI|DISETUJUI], versi,
         pracek_status[BELUM|ANTRE|PROSES|SELESAI|GAGAL], pracek_json, pracek_at,
         dibuat_oleh, created_at, updated_at, diajukan_at)          -- unik (tahun, skpd_id, sub_kegiatan_kode)
pra_rka_rincian (id, pra_rka_id, urutan, rekening_kode, kelompok, sub_kelompok, uraian, spesifikasi,
                 koefisien_json[{volume, satuan}], volume, satuan, harga, ppn_persen, jumlah, sumber_dana_kode)
pra_rka_riwayat (id, pra_rka_id, aksi[buat|ajukan|setujui|kembalikan], dari, ke, versi, catatan, actor_id, created_at)
pra_rka_versi (id, pra_rka_id, versi, snapshot_json, created_at)  -- unik (pra_rka_id, versi)
pra_rka_catatan (id, pra_rka_id, versi, tahap[BAPPERIDA|BPKAD], target[umum|header|indikator|rincian:<id>],
                 isi, selesai, actor_id, created_at)
pra_rka_tanda_tangan (id, pra_rka_id, riwayat_id unik, tahap[SKPD|BAPPERIDA|BPKAD], versi, nama, nip, jabatan,
                      gambar_png, gambar_sha256, snapshot_sha256, actor_id, created_at)
notifikasi_outbox (id = event_id, event, pra_rka_id, judul, isi, url, penerima_json[siaptuba_id],
                   data_json, status[ANTRE|TERKIRIM|GAGAL|DILEWATI], percobaan, berikutnya_at, galat, hasil_json,
                   created_at, terkirim_at)
pencocokan_sipd (id, pra_rka_id, versi, file_name, file_path, sha256, file_size,
                 status[ANTRE|PROSES|SESUAI|TIDAK_SESUAI|GAGAL], hasil_json{selisih, ringkasan, ekstraksi},
                 galat, uploaded_by, created_at, selesai_at)
-- pegawai.siaptuba_user_id = profiles.user_id (identitas penandatangan pemeriksa)
```

Catatan:

- Semua nilai uang disimpan sebagai **integer rupiah** (hindari floating point).
- Teks master disimpan **apa adanya** + kolom `normalized` untuk pencocokan.
- Kolom `berlaku_mulai/berlaku_sampai` memungkinkan satu kode punya beberapa versi.
- Kode rekening/sumber dana disimpan dalam format kanonis (D15); `kode_sumber` menyimpan kode asli bila berbeda.
- `bukti_status` menjelaskan asal status: `snapshot_terakhir`, `penonaktifan` (+ halaman), atau `tidak_tercantum_snapshot_berikut` (nonaktif tanpa bukti eksplisit — prioritas review BPKAD).
- Nilai PRA-RKA: rupiah `BigInt`, volume `Decimal(18,4)`, PPN `Decimal(5,2)`; snapshot versi menyimpan angka sebagai number JSON.
- Skema fisik: `web/prisma/schema.prisma`. Tabel master memakai nama & kolom yang identik dengan SQLite hasil pipeline (`data/master/*.sqlite`) agar query mesin sama untuk kedua backend; `tools/import_master_pg.py` memuatnya ke PostgreSQL dalam satu transaksi. Riwayat G/H/J digabung di `lampiran_history` (kolom `bagian`).

---

## 9. UX / Layar

Tampilan mengikuti halaman BPKAD di SIAPTUBA (D34): primary hijau toska `#16a085` (`theme-default.css` SIAPTUBA), kartu KPI bergradien, kop berbadge "BPKAD Kab. Tulang Bawang", logo Tulang Bawang, Public Sans; tanpa navbar, panel pengguna di bawah sidebar. Menu sidebar mengikuti peran.

**Modul A — PRA-RKA**

1. **Beranda** ✅ — kartu status (draft/revisi, di BAPPERIDA, di BPKAD, disetujui, anggaran disetujui) dan daftar "perlu tindakan Anda" sesuai peran.
2. **Daftar PRA-RKA** ✅ — filter per status, dibatasi sesuai peran. BAPPERIDA, BPKAD, dan admin juga dapat menyaring per SKPD lewat pilihan dengan pencarian nama (hanya SKPD yang punya PRA-RKA dalam lingkup mereka, beserta jumlahnya); filter SKPD dan status dapat digabung.
3. **Susun PRA-RKA** ✅ — pilih sub kegiatan dari Kepmendagri dengan pratinjau kinerja, indikator, dan satuan yang terkunci.
4. **Detail PRA-RKA** ✅ — stepper alur persetujuan; form identitas, indikator, rincian per rekening (koefisien majemuk, PPN, jumlah otomatis); panel ringkasan + Simpan/Pra-cek/Ajukan; hasil pra-cek; panel pemeriksaan (catatan umum, catatan per bagian/baris, Setujui/Kembalikan); riwayat.
5. **Cetak/ekspor PRA-RKA** ✅ — halaman cetak bergaya SIPD (tombol Cetak RKA di detail) + Excel. **Pencocokan SIPD** ✅ — kartu di detail PRA-RKA disetujui: unggah, status, ringkasan, tabel selisih, riwayat unggahan. **Tanda tangan** ✅ — kotak tanda tangan di panel Ajukan & pemeriksaan; tanda tangan tampil di riwayat.

**Modul B — Verifikasi SIPD** (admin & BPKAD)

6. **Hasil Verifikasi** ✅ (sebelumnya Beranda) — daftar dokumen dengan status, skor, E/W/I.
7. **Unggah** ✅ — drag & drop, jenis DPA/RKA, tahun, tanggal acuan.
8. **Hasil verifikasi dokumen** ✅ — stepper progres, skor, E/W/I, identitas, cakupan rule, temuan + review, penampil PDF, ekspor Excel, hapus (admin).

**Umum**

9. **Cara Kerja** ✅ — alur, basis pengetahuan, tabel rule (termasuk "Apa itu VR?"), skor, tinjauan, dan 34 istilah.
10. **Master Data** ✅ sebagian — pencarian kode, status, riwayat; impor CSV & paket uji BPKAD belum.
11. **Pengguna** ✅ — peran + SKPD operator. **Aturan** dan **Pengaturan** belum.

Prinsip: setiap temuan maksimal 2 klik dari daftar ke bukti di dokumen.

---

## 10. Kebutuhan Non-Fungsional

| Aspek          | Ketentuan                                                                                |
| -------------- | ---------------------------------------------------------------------------------------- |
| Akurasi        | Angka ≥ 99%; nomenklatur ≥ 98% (PDF digital). Dokumen scan ditandai "perlu review".      |
| Kinerja        | 10 halaman < 60 detik; 500 halaman < 10 menit (async + progres).                         |
| Determinisme   | Rule engine deterministik; hasil sama untuk input & versi aturan sama.                   |
| Auditabilitas  | Simpan file asli + hash, versi aturan, log aksi; tidak ada data yang dihapus permanen.   |
| Keamanan       | RBAC; data anggaran tidak dapat diakses publik; sesi kedaluwarsa; enkripsi saat transit. |
| Data pribadi   | Nama/NIP penandatangan disimpan minimal; bisa disamarkan di ekspor.                      |
| Deployment     | Dapat berjalan **on-premise** (Docker Compose) tanpa layanan cloud wajib.                |
| Kompatibilitas | Chrome/Edge/Firefox versi terbaru; layout responsif minimal 1280px.                      |
| Bahasa         | Antarmuka & laporan Bahasa Indonesia.                                                    |

---

## 11. Arsitektur & Teknologi

```
SIAPTUBA ──kartu modul eksternal + SSO OAuth2──► web/  Next.js 16 + TypeScript + Prisma 7
                                                   │   (UI, route handler API, sesi JWT cookie)
                                                   ▼
                                              PostgreSQL 16  ◄── worker/ (Python)
                                       master_* · documents · findings   klaim DRAFT (SKIP LOCKED),
                                       users · audit_logs                pra-cek → ekstraksi → rule
                                                   ▲                     (tools/verify_dppa.py)
                                      tools/import_master_pg.py ◄── pipeline master tools/ (SQLite)
                                       skpd · pegawai · pra_rka*      (pegawai dicari langsung ke MySQL SIAPTUBA per NIP)
                                                                       (bpkad_skpds, profiles; baca saja)
```

- **Frontend/Backend**: Next.js 16 (App Router, tanpa Cache Components karena semua halaman membaca sesi) + TypeScript + Tailwind 4; komponen sendiri bergaya Sneat (bukan shadcn/ui) agar serupa SIAPTUBA.
- **DB**: PostgreSQL 16 (server kantor) + Prisma 7 dengan adapter `@prisma/adapter-pg`; migrasi di `web/prisma/migrations`.
- **Worker**: Python (3.9+; image Docker 3.12) + pdfplumber + psycopg 3. Dua antrean, keduanya `FOR UPDATE SKIP LOCKED`: pra-cek PRA-RKA (`pra_rka.pracek_status = ANTRE`, diproses lebih dulu karena ditunggu pengguna) dan dokumen SIPD (`documents.status = DRAFT`, D21; kolom `progress` untuk stepper; terkunci > 15 menit → `FAILED`). Koneksi database yang putus (mis. VPN) disambung ulang dengan jeda 5–60 detik.
- **Database SIAPTUBA**: `SIAPTUBA_DB_URL` (akses baca MySQL): web mencari pegawai per NIP di tabel `profiles` dan menautkan akun ke `users.id` SIAPTUBA (D49).
- **Penyimpanan file**: folder `UPLOAD_DIR` bersama web & worker (volume Docker); PDF diakses hanya lewat route terautentikasi. S3-compatible di Fase 2.
- **Login**: SSO SIAPTUBA (OAuth2 authorization code ke Passport SIAPTUBA, profil dari `/api/sso/user`); login pengembangan hanya bila `AUTH_DEV_LOGIN=true` dan ditolak di production. Panduan: `docs/integrasi-siaptuba.md`.
- **Deployment**: `docker-compose.yml` (web + worker), PostgreSQL eksternal.
- **Alasan**: ekstraksi tabel PDF jauh lebih andal di Python; sisanya satu bahasa (TypeScript) agar cepat dikembangkan.

---

## 12. Rencana Rilis

| Fase                | Isi                                                                                                                                                                                                     | Status                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| **Sprint 0**        | Pipeline master data Kepmendagri → SQLite → paket uji BPKAD                                                                                                                                             | ✅ selesai (master `provisional`)             |
| **Fase A**          | Modul B: aplikasi web + worker verifikasi cetakan SIPD, SSO, review temuan, ekspor Excel                                                                                                                | ✅ selesai (2026-11-04)                       |
| **Fase A+**         | Ekstraksi sel tabel + profil DPA/RKA (31/31 dokumen korpus), kalibrasi VR-16/VR-17, batas skor, UI tema BPKAD                                                                                           | ✅ selesai (2026-11-05)                       |
| **P0**              | Fondasi PRA-RKA: peran baru, skema, sinkron SKPD & pegawai SIAPTUBA (dummy)                                                                                                                             | ✅ selesai (2026-11-05)                       |
| **P1**              | Penyusunan PRA-RKA: dropdown Kepmendagri, input manual, rincian, hitungan server, pra-cek                                                                                                               | ✅ selesai (2026-11-05)                       |
| **P2**              | Alur persetujuan BAPPERIDA → BPKAD, catatan per baris, versi, riwayat, akses per peran                                                                                                                  | ✅ selesai (2026-11-05); uji alur 26/26 lulus |
| **P4**              | Cetak/ekspor PRA-RKA bergaya SIPD + pencocokan cetakan SIPD (FR-15, FR-16); tanda tangan (FR-19); notifikasi SIAPTUBA (FR-20)                                                                           | ✅ selesai (2026-11-09); uji alur 49/49 lulus |
| **P3**              | Pagu indikatif & indikator Renja (FR-17)                                                                                                                                                                | pagu SKPD ✅ (2026-11-10); indikator Renja menunggu data BAPPERIDA |
| **Penandaan**       | Penandaan sumber dana pajak daerah ke sub kegiatan, rule pra-cek PND (D50)                                                                                                                              | ✅ selesai (2026-11-11)                       |
| **P5** ⬅ berikutnya | Uji coba 2–3 SKPD percontohan (mis. Kominfo) bersama BAPPERIDA & BPKAD, satu siklus penuh                                                                                                               | siap dimulai                                  |
| **Saran AI**        | Saran teks per kolom penyusunan PRA-RKA via OpenRouter (D51)                                                                                                                                            | ✅ lokal (2026-12-09); produksi menunggu kunci API |
| **P6**              | Standar harga SSH/SBU/HSPK/ASB (FR-18)                                                                                                                                                                  | menunggu data BPKAD                           |
| **Lainnya**         | Impor penilaian master BPKAD, layar Aturan & kamus, integrasi kartu modul + SSO produksi, deploy endpoint notifikasi SIAPTUBA, TTE BSrE                                                                 | —                                             |
| **Fase B**          | AI agent pendamping (penjelasan temuan, tanya-jawab regulasi) + Voyage embedding/rerank (saran kode pengganti, kewajaran item, saran rekening); fallback ekstraksi AI di nawasena bila diperlukan (D23) | belum mulai                                   |
| **Fase 2**          | OCR scan, dashboard pimpinan, RKA perubahan di PRA-RKA, multi-pemda, integrasi API SIPD                                                                                                                 | —                                             |

**Urutan yang disarankan dan alasannya:**

1. ~~P4~~ selesai: alur kini tertutup sampai SIPD (cetak → input → pencocokan), dengan tanda tangan dan notifikasi.
2. **P5 uji coba** dengan SKPD percontohan sekarang, memakai data dummy/manual. Masukan pengguna nyata lebih berharga daripada menambah fitur. Prasyarat: endpoint notifikasi SIAPTUBA dideploy (`VERIFIKASI_RKA_NOTIF_SECRET`), akun lokal pemeriksa dan operator dibuat admin (D41), `profiles` SIAPTUBA terisi agar identitas penandatangan resmi.
3. **P3 dan P6** segera setelah BAPPERIDA (pagu, Renja) dan BPKAD (SSH) menyerahkan datanya; struktur penggantinya sudah disiapkan sebagai input manual.
4. **Fase B** setelah alur stabil dipakai pengguna.

**Data yang perlu disiapkan pihak lain** (penentu jadwal P3/P6 dan produksi): SSH TA 2027 (BPKAD), pagu indikatif per SKPD/sub kegiatan dan indikator Renstra/Renja (BAPPERIDA), `kode_skpd` resmi di `bpkad_skpds` dan data `profiles` di SIAPTUBA, daftar akun pemeriksa & operator per SKPD, OAuth client SSO produksi.

Hasil Sprint 0 (master per 4 November 2026, seluruhnya `provisional`):

| Bagian                | Aktif  | Nonaktif | Konflik |
| --------------------- | ------ | -------- | ------- |
| C sub-kegiatan        | 3.554  | 1.216    | 13      |
| C hierarki            | 960    | 37       | —       |
| G organisasi          | 534    | 6        | —       |
| H sumber pendanaan    | 840    | 200      | —       |
| J rekening (akun 4–6) | 15.391 | 1.005    | —       |

Definisi selesai (DoD) Modul A: satu siklus penuh PRA-RKA (susun → BAPPERIDA → BPKAD → input SIPD → pencocokan SESUAI) berhasil untuk ≥ 3 SKPD percontohan tanpa isian Kepmendagri yang diketik manual.

Definisi selesai (DoD) Modul B: 20 dokumen uji (10 patuh, 10 bermasalah) diverifikasi dengan hasil sesuai ekspektasi manual, tanpa false negative pada VR-01/VR-02/VR-11. Korpus uji saat ini 31 dokumen nyata (24 Perubahan DPA, 6 RKA, 1 DPPA pergeseran), semuanya lolos ekstraksi dan pemeriksaan konsistensi tanpa temuan aritmatika palsu (`tools/test_korpus.py`).

---

## 13. Risiko & Mitigasi

| Risiko                                                              | Dampak                                         | Mitigasi                                                                                                                 |
| ------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Master data tidak lengkap (lampiran perubahan hanya diff)           | Verifikasi tidak akurat                        | ✅ Base 2021 + Perubahan I–IV sudah dikonsolidasi; sifat snapshot/diff per bagian di manifest; cakupan ditampilkan di UI |
| Kontradiksi di sumber regulasi (kode aktif sekaligus dinonaktifkan) | Error palsu atau kode lolos                    | Status `konflik` → WARNING + rujukan kedua halaman; keputusan akhir oleh BPKAD (D14)                                     |
| Format kode berbeda antar versi regulasi                            | Kode valid dianggap tidak ada                  | Normalisasi ke format kanonis + simpan `kode_sumber` (D15)                                                               |
| Master belum divalidasi BPKAD                                       | Temuan bersandar data salah                    | Paket uji per batch, penanda `master_provisional` di temuan, impor hasil penilaian                                       |
| Ekstraksi PDF SIPD berubah format / variasi tata letak              | Ekstraksi gagal                                | Parser berbasis koordinat header + uji regresi berbasis mutasi; kumpulkan ≥ 20 dokumen uji lintas SKPD                   |
| OCR dokumen scan tidak akurat                                       | False positive/negative                        | Tandai "perlu review", wajib konfirmasi manusia                                                                          |
| Perubahan regulasi di tengah tahun                                  | Aturan usang                                   | Versioning regulasi + tanggal berlaku + peringatan                                                                       |
| Dokumen memuat data sensitif                                        | Kebocoran                                      | RBAC, on-prem, enkripsi, retensi terbatas; PDF sumber & hasil tidak disimpan di repositori kode                          |
| Item & harga belanja masih input manual (SSH belum tersedia)        | SKPD masih dapat mengarang item/harga          | Kode & nomenklatur sudah terkunci; pemeriksaan BPKAD + pra-cek (VR-16/17/18); prioritaskan SSH (P6)                      |
| Data SKPD & pegawai masih dummy                                     | Kode SKPD/penandatangan tidak sesuai kenyataan | Ditandai dummy di UI; lengkapi `kode_skpd` & `profiles` SIAPTUBA sebelum uji coba                                        |
| Yang diinput ke SIPD berbeda dari PRA-RKA disetujui                 | Persetujuan tidak bermakna                     | Pencocokan otomatis cetakan SIPD (P4)                                                                                    |
| Beban & keterlambatan pemeriksaan BAPPERIDA/BPKAD                   | Penyusunan anggaran tertahan                   | Beranda antrean per pemeriksa, catatan per baris; notifikasi (berikutnya)                                                |

---

## 14. Keputusan yang Sudah Ditetapkan

| #   | Keputusan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Status                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Input MVP: PDF **digital** hasil SIPD (bukan scan)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | ✅ ditetapkan                                                                                                                                                                                                   |
| D2  | Cakupan master: **kabupaten/kota** (C, G, H, J + penonaktifan terkait, termasuk `PENONAKTIFAN_K` sebagai bukti nonaktif rekening akun 4/5/6); lampiran I dan K (LO) ditunda ke Fase 2                                                                                                                                                                                                                                                                                                                                                                                                                  | ✅ ditetapkan                                                                                                                                                                                                   |
| D3  | Single-tenant, satu instance per pemda                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | ✅ ditetapkan                                                                                                                                                                                                   |
| D4  | Stack: Next.js + PostgreSQL + worker Python                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ✅ ditetapkan                                                                                                                                                                                                   |
| D5  | Deployment on-prem (Docker)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ✅ ditetapkan                                                                                                                                                                                                   |
| D6  | Peran MVP: admin + verifikator                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | ⤴ digantikan D25                                                                                                                                                                                                |
| D7  | Output: Excel + PDF                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | ✅ ditetapkan                                                                                                                                                                                                   |
| D8  | Tanpa koreksi otomatis dokumen (Modul B). Modul A tidak mengoreksi, tetapi mencegah lewat isian dari master                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ✅ ditetapkan                                                                                                                                                                                                   |
| D9  | Integrasi SIPD ditunda ke Fase 2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | ✅ ditetapkan                                                                                                                                                                                                   |
| D10 | **Tidak ada split fisik PDF**; memakai scope manifest + rentang halaman                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | ✅ ditetapkan                                                                                                                                                                                                   |
| D11 | Konsolidasi base 2021 + perubahan 2023→2026, **versi terbaru menang**, penonaktifan akumulatif. Sifat sumber ditetapkan per dokumen × bagian di manifest: **C dan G = snapshot penuh** (kode yang hilang dari snapshot berikutnya otomatis nonaktif); **H dan J = diff/parsial** pada perubahan (kode tidak hilang karena tidak disebut ulang; status nonaktif hanya dari `PENONAKTIFAN_H`/`PENONAKTIFAN_K` eksplisit), dengan pengecualian yang dicatat di manifest (base 2021 dan H 2024 = snapshot)                                                                                                 | ✅ ditetapkan                                                                                                                                                                                                   |
| D12 | **Validasi master oleh BPKAD**, status per baris `provisional/verified/rejected`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | ✅ ditetapkan                                                                                                                                                                                                   |
| D13 | Urutan versi: 1317/2023 = I, 3406/2024 = II, 2850/2025 = III, 861/2026 = IV                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ✅ ditetapkan                                                                                                                                                                                                   |
| D14 | Kode yang tercantum aktif di lampiran pemutakhiran **dan** di lampiran penonaktifan pada dokumen yang sama diberi status master **`konflik`**; rule engine menghasilkan **WARNING** "perlu konfirmasi BPKAD". Kasus nyata: 13 sub-kegiatan program `3.29.05` di Kepmendagri 900.1-861/2026 (Lampiran I.C hal. 2010–2021 vs II.C hal. 2680–2681), terverifikasi visual                                                                                                                                                                                                                                  | ✅ ditetapkan (2026-11-04)                                                                                                                                                                                      |
| D15 | Format kanonis kode rekening/sumber dana mengikuti SIPD dengan lebar segmen `1.1.2.2.3.5` (mis. `5.1.02.02.001.00046`). Lampiran 2021–2024 dan daftar penonaktifan memakai lebar `2/4` (mis. `5.1.02.02.01.0046`), H sebelum 2024 tanpa padding; semuanya dinormalisasi saat konsolidasi, kode asli disimpan di `kode_sumber`                                                                                                                                                                                                                                                                          | ✅ diterapkan (Sprint 0)                                                                                                                                                                                        |
| D16 | VR-02 tetap **Error** walaupun dokumen disusun sebelum penonaktifan berlaku (kode aktif pada tanggal dokumen, nonaktif pada tanggal acuan); pesan temuan menjelaskan kondisi tanggal tersebut dan kewajiban penyesuaian pada pergeseran/perubahan berikutnya. VR-21 (Error) tetap untuk dokumen yang disusun pada/setelah penonaktifan                                                                                                                                                                                                                                                                 | ✅ ditetapkan (2026-11-04)                                                                                                                                                                                      |
| D17 | Selama tahap uji coba, rule engine memakai master `provisional` (dengan penanda `master_provisional` pada temuan); fokus uji coba adalah alur berjalan dan hasil sesuai ekspektasi. Kebenaran isi master diuji bersama BPKAD                                                                                                                                                                                                                                                                                                                                                                           | ✅ ditetapkan (2026-11-04)                                                                                                                                                                                      |
| D18 | Kode pengganti sub-kegiatan nonaktif ditentukan **heuristik** selama uji coba: `kode_pengganti` di master bila terisi, selain itu sub-kegiatan aktif dengan indikator identik dalam kegiatan yang sama. Hasil heuristik ditinjau bersama BPKAD; pemetaan resmi (bila ada) menggantikannya                                                                                                                                                                                                                                                                                                              | ✅ ditetapkan (2026-11-04)                                                                                                                                                                                      |
| D19 | Skor kepatuhan selama uji coba: `max(0, 100 − 20·E − 5·W − 1·I)`, hanya temuan `OPEN`/`ACCEPT` yang dihitung (§7.6); bobot dapat dievaluasi ulang setelah 20 dokumen uji                                                                                                                                                                                                                                                                                                                                                                                                                               | ✅ ditetapkan (2026-11-04)                                                                                                                                                                                      |
| D20 | Aplikasi **terpisah** dari SIAPTUBA (repo `verifikasi-rka`, stack D4), didaftarkan di SIAPTUBA sebagai **sub-modul eksternal BPKAD** dan memakai **SSO SIAPTUBA**; peran dikelola di aplikasi ini                                                                                                                                                                                                                                                                                                                                                                                                      | ✅ ditetapkan (2026-11-04)                                                                                                                                                                                      |
| D21 | Database aplikasi di PostgreSQL server kantor (`verifikasi_rka`, akses via VPN); antrean worker memakai tabel `documents`, tanpa Redis                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | ✅ ditetapkan (2026-11-04)                                                                                                                                                                                      |
| D22 | **Jenis dokumen pilihan pengguna menentukan profil ekstraksi** (tanpa deteksi otomatis): `DPA` (DPA, Perubahan DPA, DPPA pergeseran) atau `RKA` (RKA-Belanja SKPD murni/perubahan). Pilihan divalidasi: label khas profil dan tahun anggaran di kop wajib cocok, jika tidak proses berhenti dengan pesan untuk mengunggah ulang                                                                                                                                                                                                                                                                        | ✅ ditetapkan (2026-11-05)                                                                                                                                                                                      |
| D23 | Ekstraksi **hybrid**: lokal berbasis sel tabel lebih dulu; bila gagal atau tidak lolos pemeriksaan konsistensi, dikirim ke AI lewat endpoint baru di **nawasena-chat-agent** (bukan turunan `verifikasiDokumen.ts`). Hasil AI wajib lolos grounding (angka/kode ada di teks PDF) dan rekonsiliasi sebelum dipakai. Pengiriman dokumen ke penyedia AI diizinkan                                                                                                                                                                                                                                         | ✅ ditetapkan (2026-11-05); fallback AI **ditunda**: korpus 31 dokumen dan 10 DPA unggahan uji lolos ekstraksi lokal. Dibangun bila ada dokumen yang gagal lokal/tidak konsisten (format baru, cetakan berbeda) |
| D24 | Kalibrasi rule: **SSH belum termasuk PPN**, jadi VR-17 tetap Warning untuk jasa pihak ketiga yang objek PPN; rekening bukan objek PPN (honorarium & jasa tenaga perorangan, PPPK, iuran jaminan, pajak/bea, tagihan utilitas) dikecualikan lewat kamus `ppn_bukan_objek`. **Potongan skor dibatasi per rule per dokumen**: Warning maks. 15, Info maks. 3, Error tanpa batas. **VR-16** dikecualikan untuk belanja pegawai (5.1.01), hibah (5.1.05), bansos (5.1.06); pada belanja barang (5.1.02.01) spesifikasi yang mengulang uraian cukup Info (kamus `spesifikasi`). ORG dibiarkan seperti semula | ✅ ditetapkan (2026-11-05)                                                                                                                                                                                      |
| D25 | **Alur PRA-RKA** (diskusi BPKAD): SKPD menyusun PRA-RKA → BAPPERIDA → BPKAD → SKPD input ke SIPD. Peran: `admin`, `operator_skpd`, `verifikator_bapperida`, `verifikator_bpkad` (peran `verifikator` lama menjadi `verifikator_bpkad`)                                                                                                                                                                                                                                                                                                                                                                 | ✅ ditetapkan (2026-11-05)                                                                                                                                                                                      |
| D26 | Tahun anggaran **2027**, RKA murni; RKA perubahan (sebelum/sesudah) menyusul                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | ✅ ditetapkan (2026-11-05)                                                                                                                                                                                      |
| D27 | Satu PRA-RKA = **satu sub kegiatan**, seperti cetakan SIPD                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | ✅ ditetapkan (2026-11-05)                                                                                                                                                                                      |
| D28 | **Dropdown hanya untuk data yang ada di Kepmendagri** (sub kegiatan, sumber pendanaan, kode rekening, indikator keluaran & satuan). Isian lain diinput manual sampai data resminya tersedia. Sub kegiatan dibatasi bidang urusan SKPD; kode `X.XX` dikonkretkan ke bidang utama SKPD                                                                                                                                                                                                                                                                                                                   | ✅ ditetapkan (2026-11-05)                                                                                                                                                                                      |
| D29 | Pembagian pemeriksaan: BAPPERIDA = program, sub kegiatan, indikator, pagu; BPKAD = rekening, item, harga, PPN, total                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | ✅ ditetapkan (2026-11-05)                                                                                                                                                                                      |
| D30 | Belanja pegawai diisi SKPD per rekening `5.1.01` (koefisien 1 Tahun); integrasi data kepegawaian menyusul                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | ✅ ditetapkan (2026-11-05)                                                                                                                                                                                      |
| D31 | Fitur verifikasi cetakan SIPD (Modul B) dipertahankan untuk DPA berjalan dan dipakai ulang untuk pencocokan SIPD (P4)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | ✅ ditetapkan (2026-11-05)                                                                                                                                                                                      |
| D32 | Nama SKPD dari SIAPTUBA **`bpkad_skpds`**, data pegawai dari **`profiles`** (bukan `users`); hanya dibaca lalu disalin. Selama pengembangan boleh **data dummy berformat asli**, ditandai dan hanya dibuat dengan `--dummy`                                                                                                                                                                                                                                                                                                                                                                            | ✅ ditetapkan (2026-11-05)                                                                                                                                                                                      |
| D33 | Pengajuan ulang setelah revisi kembali ke **tahap yang mengembalikan**; kembalikan wajib bercatatan; ajukan wajib pra-cek bersih dari Error                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ✅ diterapkan (P2)                                                                                                                                                                                              |
| D34 | UI mengikuti halaman BPKAD SIAPTUBA: primary `#16a085`, kartu KPI gradien, logo Tulang Bawang, tanpa navbar (panel pengguna di sidebar), menu per peran                                                                                                                                                                                                                                                                                                                                                                                                                                                | ✅ ditetapkan (2026-11-05)                                                                                                                                                                                      |
| D35 | Ajukan wajib tanda tangan **Kepala SKPD**; Setujui BAPPERIDA/BPKAD wajib tanda tangan pemeriksa; Kembalikan tanpa tanda tangan                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | ⤴ diganti D44 (2026-11-10): tanda tangan oleh Kepala Bidang & Kepala SKPD saat menyetujui                                                                                                                       |
| D36 | Tanda tangan = goresan kanvas (PNG) + SHA-256 gambar & snapshot versi; tidak tersertifikasi, TTE BSrE menyusul                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | ✅ diterapkan (2026-11-09)                                                                                                                                                                                      |
| D37 | Notifikasi lewat **satu endpoint** baru di SIAPTUBA (diizinkan) bertanda HMAC; outbox transaksional + percobaan ulang di verifikasi-rka                                                                                                                                                                                                                                                                                                                                                                                                                                                                | ✅ diterapkan (2026-11-09)                                                                                                                                                                                      |
| D38 | Cetak PRA-RKA mengikuti tata letak **Cetak RKA Rincian Belanja SIPD versi murni** (contoh: `rka/2. Koordinasi pelaksanaan Manajemen SPBE.xlsx` + cetakan SIPD), tabel TAPD diganti tabel Pemeriksa PRA-RKA                                                                                                                                                                                                                                                                                                                                                                                             | ✅ diterapkan (2026-11-09)                                                                                                                                                                                      |
| D39 | Cetakan SIPD untuk pencocokan diunggah **operator SKPD**; status pencocokan terpisah dari status persetujuan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | ✅ diterapkan (2026-11-09)                                                                                                                                                                                      |
| D40 | Item di luar SSH boleh diusulkan SKPD, diputuskan BPKAD (berlaku setelah P6). Pagu (P3) **ditunda**: penentu pagu indikatif = BAPPERIDA (Renja/RKPD), plafon = TAPD (KUA-PPAS); perlakuan blokir/peringatan diputuskan saat P3                                                                                                                                                                                                                                                                                                                                                                         | ✅ ditetapkan (2026-11-09)                                                                                                                                                                                      |
| D41 | **Akun lokal** (NIP + kata sandi) dikelola admin; SSO SIAPTUBA tidak dipakai untuk saat ini demi kemudahan pengembangan & manajemen pengguna                                                                                                                                                                                                                                                                                                                                                                                                                                                           | ✅ diterapkan (2026-11-10)                                                                                                                                                                                      |
| D42 | Hak lihat PRA-RKA **per bidang**; Kepala SKPD melihat seluruh bidang SKPD-nya                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | ✅ diterapkan (2026-11-10)                                                                                                                                                                                      |
| D43 | SKPD & bidang dikelola aplikasi (admin); sinkron SIAPTUBA hanya menambah SKPD baru                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | ✅ diterapkan (2026-11-10)                                                                                                                                                                                      |
| D44 | Alur: operator bidang → **Kepala Bidang** (setujui) → **Kepala SKPD** (setujui) → langsung BAPPERIDA → BPKAD; **tanpa pengajuan bulk**; persetujuan tercatat di riwayat; PRA-RKA yang dikembalikan dari tahap mana pun kembali ke operator dan disetujui ulang Kabid lalu Kadis; persetujuan di SIAPTUBA ditunda (fokus web)                                                                                                                                                                                                                                                                           | ✅ diterapkan (2026-11-10)                                                                                                                                                                                      |
| D45 | Pagu SKPD ditetapkan BAPPERIDA sebelum SKPD menyusun; Kepala SKPD membagi pagu ke bidang dan dapat mengubah pembagiannya; total PRA-RKA boleh kurang dari pagu, tidak boleh lebih (syarat "teralokasi semua" dihapus); menggantikan penundaan P3 di D40                                                                                                                                                                                                                                                                                                                                                | ✅ diterapkan (2026-11-10); pembagian per bidang dihapus D48                                                                                                                                                    |
| D46 | Temuan pra-cek dapat diklik menuju kolom isiannya; pilihan kode rekening menampilkan keterangan Kepmendagri 050-5889 ("Digunakan untuk mencatat …") & dikelompokkan per rincian objek                                                                                                                                                                                                                                                                                                                                                                                                                  | ✅ diterapkan (2026-11-10)                                                                                                                                                                                      |
| D47 | **Kepala SKPD** menambah & mengelola bidang SKPD-nya sendiri (SKPD paling paham strukturnya); admin tetap dapat mengelola bidang semua SKPD; akun pengguna tetap dibuat admin                                                                                                                                                                                                                                                                                                                                                                                                                          | ✅ diterapkan (2026-11-10)                                                                                                                                                                                      |
| D48 | Revisi pagu: bidang menyusun PRA-RKA **tanpa menunggu pembagian pagu** (pembagian per bidang dihapus); **Kepala SKPD** dapat **mengubah** isian (Draft/Perlu revisi/Menunggu Kepala SKPD; perubahan tercatat di riwayat, persetujuannya mengikat versi isian baru) dan **menghapus** PRA-RKA bidang selama belum di pemeriksa (alasan wajib, isi disimpan di audit log, operator diberi notifikasi); angka pagu & pemakaian di lingkungan SKPD **hanya terlihat Kepala SKPD**; batas pagu ditegakkan saat Kepala SKPD menyetujui                                                                       | ✅ diterapkan (2026-11-10)                                                                                                                                                                                      |
| D49 | SKPD = daftar SKPD SIPD (impor Excel; non-SIPD dinonaktifkan). Data pegawai **tidak disalin**: dicari langsung ke database SIAPTUBA per NIP (isi form akun) dan akun ditautkan ke `users.id` SIAPTUBA untuk notifikasi; `tools/sinkron_siaptuba.py` dihapus                                                                                                                                                                                                                                                                                                                                            | ✅ diterapkan (2026-11-10)                                                                                                                                                                                      |
| D50 | Penandaan penggunaan hasil penerimaan pajak daerah: **sumber dana yang dikunci ke sub kegiatan**, bukan sebaliknya. Sumber dana pajak yang ditandai (termasuk level induknya) hanya boleh untuk sub kegiatan di daftar (rule PND, Error); sub kegiatan di daftar tetap boleh didanai sumber lain. Daftar "Pajak Rokok" hanya memuat kewenangan provinsi/otsus; kabupaten memakai Bagi Hasil Pajak Rokok. DBH Sawit & DAU yang ditentukan penggunaannya menyusul dengan pola yang sama | ✅ diterapkan (2026-11-11) |
| D51 | **Asisten saran AI per kolom, bukan penyusun RKA.** AI (OpenRouter, model diatur `SARAN_AI_MODEL`) hanya mengusulkan teks bebas yang diminta pengguna lewat tombol ✨; data master tetap dari dropdown dan tidak ditanyakan ke AI. Konteks disusun di server dari basis data + isian teks yang belum disimpan; **tanpa nominal, nama, maupun NIP**, dan penyedia model dibatasi `data_collection: deny`. Alokasi, harga, dan volume tidak diusulkan (angka fakta/SSH). Saran tidak memengaruhi pra-cek, skor, maupun `engine_version`; setiap permintaan diaudit `saran_ai` dan dibatasi 15/menit per akun; `SARAN_AI=off` mematikannya | ✅ diterapkan (2026-12-09) |
| D52 | **Hanya PRA-RKA berstatus Draft yang dapat dihapus** (mengganti hak hapus Kepala SKPD di D48 untuk Perlu revisi/Menunggu Kepala Bidang/Kepala SKPD). Yang berhak: operator bidang pemilik (cukup konfirmasi, tanpa notifikasi) dan Kepala SKPD-nya (alasan wajib, bidang diberi tahu). Tombol Hapus tersedia di daftar PRA-RKA dan halaman detail; server menolak status lain dengan 409. Isi terakhir tetap disimpan di audit log | ✅ diterapkan (2026-12-09) |
| D53 | **Pencarian kode rekening berdasarkan makna.** Bila pencarian kata kunci di "Tambah kode rekening belanja" tidak menemukan apa pun (mis. "zoom", "chat gpt", "lisensi"), tampil tombol **Cari dengan AI**: kueri dijadikan embedding (OpenRouter, `google/gemini-embedding-001`, 768 dimensi) dan dicocokkan dengan pgvector. Indeks `rekening_cari` berisi **pengetahuan AI** per kode (contoh barang/jasa, sinonim, nama produk, sifat sewa/pemeliharaan/modal) yang dibuat LLM dari uraian, jalur induk, dan keterangan Kepmendagri oleh `tools/perkaya_rekening.py`. **Kepmendagri tetap sumber kebenaran**: master dan keterangannya tidak ditambah/dikurangi/diubah; pengetahuan AI tidak ditampilkan, dropdown tetap memperlihatkan uraian & keterangan resmi. Pencarian sub kegiatan belum memakai cara ini | ✅ diterapkan (2026-12-13) |
| D54 | **Kepala SKPD mengelola akun Operator SKPD dan Kepala Bidang di SKPD-nya** (tambah, ubah, nonaktifkan, reset sandi) di menu Pengguna; mengganti "akun pengguna tetap dibuat admin" pada D47. Hapus = nonaktifkan (jejak PRA-RKA, riwayat, dan tanda tangan tetap utuh). NIP yang menurut SIAPTUBA milik SKPD lain ditolak. Akun Kepala SKPD dan peran lintas SKPD tetap dikelola admin. |
| D55 | **Kepala Bidang boleh menyusun PRA-RKA** di bidangnya (ada operator atau tidak), karena sebagian SKPD tidak punya operator. Pengajuan Kepala Bidang langsung ke Kepala SKPD dengan tanda tangan Kepala Bidang (tahap Kepala Bidang tidak diulang). Kepala Bidang dapat mengubah PRA-RKA operator saat Draft, Perlu revisi, dan Menunggu Kepala Bidang (tercatat di riwayat), serta menghapus Draft. |
| D56 | **Tanda tangan QR menggantikan goresan kanvas.** Saat menyetujui (dan saat Kepala Bidang mengajukan), penanda tangan mencentang pernyataan; server membuat QR berisi tautan verifikasi `/v/<id>`. Halaman verifikasi wajib login, menampilkan identitas penanda tangan dan waktunya, serta mengecek ulang hash isian. Tetap bukan TTE tersertifikasi BSrE (D36). |
| D57 | **Tahun berjalan PRA-RKA menjadi 2028; PRA-RKA 2027 menjadi arsip.** Daftar PRA-RKA mendapat pilihan tahun (2028 bawaan, tahun sebelumnya bertanda arsip). PRA-RKA arsip tetap dapat dibuka, dicetak, dan diekspor, tetapi tidak dapat diubah, diajukan, disetujui, dikembalikan, dihapus, atau diunggah cetakan SIPD-nya; server menjawab 409. Pagu SKPD 2028 perlu ditetapkan ulang oleh BAPPERIDA sebelum bidang dapat menyusun. | ✅ diterapkan (2026-12-30) |

### Pertanyaan yang Masih Terbuka

1. Apakah laporan harus mengikuti format resmi tertentu (mis. kertas kerja pemeriksaan BPKAD)?
2. Apakah diperlukan dukungan multi-tahun anggaran dan perbandingan antar tahun?
3. Apakah ada API SIPD yang tersedia untuk integrasi Fase 2?
4. Pagu indikatif (P3): sumber data (Renja/KUA-PPAS) dan perlakuan **blokir** atau **peringatan** — ditunda (D40).
5. Apakah SIPD dapat mengekspor RKA murni ke Excel secara langsung (bila ya, pencocokan dapat menerima .xlsx selain PDF)?
6. Apakah tanda tangan kanvas cukup untuk uji coba P5, atau BPKAD menghendaki TTE BSrE sejak awal?

---

## 15. Glosarium

| Istilah          | Arti                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| RKA-SKPD         | Rencana Kerja dan Anggaran Satuan Kerja Perangkat Daerah                                                 |
| DPA / DPPA       | Dokumen Pelaksanaan Anggaran / Dokumen Pelaksanaan Perubahan Anggaran                                    |
| KKN              | Klasifikasi, Kodefikasi, dan Nomenklatur                                                                 |
| Sub kegiatan     | Unit terkecil nomenklatur perencanaan (kode 6 segmen)                                                    |
| Rekening         | Kode akun keuangan daerah (6 segmen: akun.kelompok.jenis.objek.rincian.sub; lebar kanonis `1.1.2.2.3.5`) |
| Penonaktifan     | Daftar kode/nomenklatur yang tidak boleh dipakai lagi (Lampiran II)                                      |
| Snapshot / diff  | Sifat lampiran: daftar lengkap (absen = nonaktif) / hanya baris baru-berubah (absen ≠ nonaktif)          |
| Konflik          | Status master untuk kode yang di sumber tercantum aktif sekaligus dinonaktifkan                          |
| Tanggal acuan    | Tanggal status master yang dipakai verifikasi (default: hari verifikasi); dibedakan dari tanggal dokumen |
| Provisional      | Baris master hasil ekstraksi yang belum dinilai BPKAD                                                    |
| PRA-RKA          | Rancangan RKA sub kegiatan yang disusun SKPD dan disetujui BAPPERIDA & BPKAD sebelum diinput ke SIPD     |
| Pra-cek          | Pemeriksaan otomatis PRA-RKA (rule VR + KLP) sebelum diajukan                                            |
| SSH/SBU/HSPK/ASB | Standar Satuan Harga, Standar Biaya Umum, Harga Satuan Pokok Kegiatan, Analisis Standar Belanja pemda    |
| Pagu indikatif   | Batas anggaran per SKPD/sub kegiatan dari KUA-PPAS                                                       |
| Renstra/Renja    | Rencana Strategis/Rencana Kerja SKPD, sumber indikator program & kegiatan                                |

---

### Lampiran A — Pemetaan sumber aturan

| Rule                              | Bagian sumber                                                                    |
| --------------------------------- | -------------------------------------------------------------------------------- |
| VR-01, VR-03, VR-04, VR-08, VR-10 | Lampiran I.C (sub-kegiatan + hierarki kab/kota)                                  |
| VR-02, VR-21                      | Lampiran II.C (penonaktifan C); Diktum KEEMPAT/KEENAM                            |
| VR-05, VR-06                      | Lampiran I.J (rekening) + penonaktifan rekening (I-K)                            |
| VR-07                             | Lampiran I.H (sumber pendanaan) + penonaktifan H                                 |
| ORG                               | Lampiran I.G (organisasi kab/kota)                                               |
| VR-11–VR-20                       | Format DPPA (contoh: `5.16 Koordinasi Pemanfaatan Portal...pdf`); kamus internal |

Rentang halaman asli per dokumen (sumber kebenaran: `data/manifest/scope.json`):

| Bagian         | 050-5889/2021 | 1317/2023 (I) | 3406/2024 (II) | 2850/2025 (III) | 861/2026 (IV) |
| -------------- | ------------- | ------------- | -------------- | --------------- | ------------- |
| C              | 341–601 (S)   | 1128–2082 (S) | 1126–1897 (S)  | 1109–2093 (S)   | 1223–2219 (S) |
| G              | 630–642 (S)   | —             | 1935–1949 (S)  | —               | —             |
| H              | 643–660 (S)   | 2083–2084 (D) | 1950–1960 (S)  | 2094–2097 (D)   | 2220–2240 (D) |
| J              | 4317–5258 (S) | 2561–2745 (D) | 2297–2416 (D)  | 2882–3105 (D)   | 2312–2357 (D) |
| Penonaktifan C | —             | 3194–3266     | 2634–2658      | 3551–3660       | 2562–2684     |
| Penonaktifan H | —             | 3267          | 2659–2662      | 3661            | —             |
| Penonaktifan K | —             | —             | 2663–2747      | 3662–3674       | —             |

(S) = snapshot, (D) = diff. Tanggal ditetapkan: 27-12-2021, 23-06-2023, 27-08-2024, 31-07-2025, 07-05-2026.

### Lampiran B — Contoh keluaran temuan

Keluaran prototipe `verify_dppa.py` untuk sampel DPPA Tulang Bawang (tanggal dokumen 16-03-2026, tanggal acuan 04-11-2026; 1 E, 8 W, 2 I; skor 38). Kutipan:

| Hal. | Baris / item              | Kode                   | Rule  | Sev | Pesan                                                                                                                                                    | Rujukan                                                     |
| ---- | ------------------------- | ---------------------- | ----- | --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1    | Sub Kegiatan              | 2.16.03.2.02.0025      | VR-02 | E   | Kode dinonaktifkan sejak 2026-05-07. Pengganti: 2.16.03.2.02.0042. Pada tanggal dokumen kode masih berlaku; wajib disesuaikan pada perubahan berikutnya. | Kepmendagri 900.1-861/2026 hal. 2655 (II.C); Diktum KEEMPAT |
| 1    | Keluaran Sub Kegiatan     | 2.16.03.2.02.0025      | VR-08 | W   | Indikator keluaran identik dengan sub kegiatan aktif 2.16.03.2.02.0042.                                                                                  | Kepmendagri 900.1-861/2026 hal. 1833                        |
| 2    | Layanan WhatsApp Bussines | 5.1.02.02.001.00046    | VR-06 | W   | Kemungkinan salah ketik: "bussines" → "business".                                                                                                        | Kamus salah ketik                                           |
| 2    | Layanan AI ChatGPT Plus   | 5.1.02.02.001.00046    | VR-17 | W   | PPN 0% pada belanja jasa pihak ketiga; lampirkan dasar pembebasan.                                                                                       | Ketentuan perpajakan (PPN)                                  |
| 2    | Layanan AI ChatGPT Plus   | 5.1.02.02.001.00046    | VR-18 | W   | Uraian tidak lazim untuk objek "Belanja Jasa Konversi Aplikasi/Sistem Informasi" (kata kunci: chatgpt, layanan ai).                                      | Kamus internal VR-18                                        |
| 1    | Organisasi                | 2.16.2.20.2.21.17.0000 | ORG   | I   | Nama organisasi tidak sama dengan nomenklatur perangkat daerah gabungan urusan 2.16.2.20.2.21.                                                           | Lampiran G (Kepmendagri 900.1.15.5-3406/2024)               |
| 3    | Februari                  | —                      | VR-19 | I   | Seluruh anggaran (Rp27.300.000) direncanakan terealisasi pada Februari, padahal pelaksanaan Januari–Desember.                                            | Praktik baik                                                |
