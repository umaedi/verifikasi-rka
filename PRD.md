# PRD — Aplikasi Verifikasi RKA/DPPA

| Field               | Nilai                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Nama produk (kerja) | **Verifikasi RKA**                                                                                                                         |
| Versi dokumen       | 0.3 (draft, direvisi setelah Fase A)                                                                                                       |
| Tanggal             | 4 November 2026                                                                                                                            |
| Status              | **Draft — menunggu review**                                                                                                                |
| Pemilik produk      | _(isi nama)_                                                                                                                               |
| Dokumen acuan       | `docs/ringkasan-sumber-dokumen.md`, `data/manifest/scope.json`, Kepmendagri 050-5889/2021 + Perubahan I–IV, contoh DPPA Kab. Tulang Bawang |

> Dokumen ini adalah draft. Bagian **§14 Keputusan** memuat keputusan yang sudah ditetapkan dan pertanyaan yang masih perlu Anda konfirmasi.

### Riwayat perubahan

| Versi | Tanggal    | Perubahan                                                                                                                                                                                                                                                                                                                                    |
| ----- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1   | 2026-11-03 | Draft awal                                                                                                                                                                                                                                                                                                                                   |
| 0.2   | 2026-11-04 | Disesuaikan dengan hasil Sprint 0: status master `konflik` (FR-03, D14), format kode rekening kanonis (D15), `master_hierarki` dan kolom master lengkap (§8), sifat sumber per dokumen×bagian (FR-07b), pemakaian master `provisional` (FR-07c), rule ORG + skor (§7), Lampiran A untuk semua versi, perbaikan inkonsistensi status/severity |
| 0.2.1 | 2026-11-04 | Keputusan D16 (VR-02 tetap Error), D17 (master `provisional` dipakai selama uji coba), D18 (kode pengganti heuristik), D19 (rumus skor)                                                                                                                                                                                                      |
| 0.3.2 | 2026-11-05 | Kalibrasi VR-17 dan batas potongan skor per rule (D24) |
| 0.3.1 | 2026-11-05 | Ekstraksi berbasis sel tabel + profil DPA/RKA (D22), rencana ekstraksi hybrid dengan AI di nawasena (D23), pencocokan kode lintas urusan `X.XX` |
| 0.3   | 2026-11-04 | Fase A: aplikasi terpisah yang ditautkan dari SIAPTUBA sebagai modul eksternal + SSO (D20), antrean tabel `documents` (D21); §9 layar aktual, §11 arsitektur aktual, §12 status                                                                                                                                                              |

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

---

## 2. Tujuan & Metrik Keberhasilan

### 2.1 Tujuan

1. Memverifikasi kepatuhan kodefikasi & nomenklatur RKA/DPPA terhadap master regulasi yang berlaku pada tanggal dokumen.
2. Memverifikasi konsistensi internal dokumen (hierarki, indikator, aritmatika, rekap).
3. Menghasilkan laporan temuan yang jelas, berprioritas, dan dapat ditelusuri ke baris dokumen + rujukan regulasi.
4. Mengurangi waktu verifikasi manual dari jam ke menit.

### 2.2 Metrik

| Metrik                                         | Target MVP                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------- |
| Waktu verifikasi 1 DPPA (≤10 hlm, PDF digital) | < 1 menit                                                                             |
| Presisi ekstraksi angka (vol/harga/jumlah)     | ≥ 99%                                                                                 |
| Presisi ekstraksi teks nomenklatur             | ≥ 98% (PDF digital), ≥ 95% (scan, wajib review)                                       |
| Recall rule kode tidak aktif                   | 100% (tidak boleh lolos; kode `konflik` dihitung tertangkap bila menghasilkan temuan) |
| Temuan memiliki rujukan baris + regulasi       | 100%                                                                                  |
| False positive pada dokumen patuh              | ≤ 2%                                                                                  |

---

## 3. Pengguna & Peran

| Persona                             | Kebutuhan utama                                                  |
| ----------------------------------- | ---------------------------------------------------------------- |
| **Verifikator** (inspektorat/BPKAD) | Unggah dokumen, lihat temuan, beri catatan, ekspor laporan       |
| **Operator SKPD**                   | Unggah dokumen sendiri, lihat temuan, perbaiki lalu unggah ulang |
| **Admin**                           | Kelola master regulasi, aturan, pengguna, dan log                |
| **Pimpinan** (opsional)             | Dashboard ringkas & rekap kepatuhan                              |

Peran MVP: `admin`, `verifikator`. `operator` dan `pimpinan` masuk Fase 2.

Login memakai SSO SIAPTUBA (D20). SIAPTUBA tidak mengirim peran, jadi peran dikelola di aplikasi ini: ID di `ADMIN_SIAPTUBA_IDS` otomatis admin; pengguna lain berstatus "belum ada akses" sampai admin memberinya peran verifikator.

---

## 4. Ruang Lingkup

### 4.1 Termasuk (MVP)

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
- Integrasi langsung API SIPD (masuk Fase 2).
- OCR untuk dokumen hasil scan (Fase 2; MVP hanya memberi peringatan bila PDF tidak punya text layer).
- Multi-tenant / multi-pemda dalam satu instance (Fase 2).
- Tanda tangan elektronik & alur persetujuan berjenjang.
- Verifikasi dokumen perencanaan (Renstra/Renja/RKPD) — fokus dokumen penganggaran.

---

## 5. Alur Pengguna Utama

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

### FR-01 Unggah dokumen

- Menerima PDF ≤ 25 MB; deteksi otomatis apakah ada text layer.
- Hitung SHA-256, simpan file asli (immutable), tolak duplikat dengan peringatan.
- Metadata wajib: tahun anggaran, jenis dokumen (DPPA/RKA/DPA), SKPD (boleh auto-deteksi dari header).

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
| VR-16 | Spesifikasi item wajib ada dan tidak sekadar mengulang uraian                                                                    | W        | Format DPPA           |
| VR-17 | PPN 0% pada jasa pihak ketiga (objek dalam kamus, awal: `5.1.02.02`) perlu justifikasi                                           | W        | Ketentuan perpajakan  |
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
```

Catatan:

- Semua nilai uang disimpan sebagai **integer rupiah** (hindari floating point).
- Teks master disimpan **apa adanya** + kolom `normalized` untuk pencocokan.
- Kolom `berlaku_mulai/berlaku_sampai` memungkinkan satu kode punya beberapa versi.
- Kode rekening/sumber dana disimpan dalam format kanonis (D15); `kode_sumber` menyimpan kode asli bila berbeda.
- `bukti_status` menjelaskan asal status: `snapshot_terakhir`, `penonaktifan` (+ halaman), atau `tidak_tercantum_snapshot_berikut` (nonaktif tanpa bukti eksplisit — prioritas review BPKAD).
- Skema fisik: `web/prisma/schema.prisma`. Tabel master memakai nama & kolom yang identik dengan SQLite hasil pipeline (`data/master/*.sqlite`) agar query mesin sama untuk kedua backend; `tools/import_master_pg.py` memuatnya ke PostgreSQL dalam satu transaksi. Riwayat G/H/J digabung di `lampiran_history` (kolom `bagian`).

---

## 9. UX / Layar

Tampilan mengikuti design system SIAPTUBA (navy `#1E2A5E`, Public Sans, gaya kartu Sneat). Status per layar setelah Fase A:

1. **Beranda** ✅ — statistik (dokumen, selesai, rata-rata skor, total Error), daftar dokumen dengan status, skor, E/W/I.
2. **Unggah** ✅ — drag & drop, jenis/tahun/tanggal acuan, penjelasan langkah yang akan terjadi.
3. **Hasil verifikasi** ✅ — stepper progres langsung (unggah → pra-cek → ekstraksi → pencocokan master & rule → hasil), kartu skor, E/W/I, kode nonaktif yang dipakai, identitas dokumen hasil ekstraksi, cakupan rule, ekspor Excel.
4. **Detail temuan** ✅ — tabel temuan (filter severity/rule/status), panel kanan: seharusnya vs tertulis, rujukan, penanda master provisional, cara rule memeriksa, aksi review + catatan.
5. **Penampil dokumen** ✅ sebagian — modal PDF yang melompat ke halaman temuan; highlight baris belum ada.
6. **Cara Kerja** ✅ (tambahan) — alur 7 langkah, basis pengetahuan (regulasi + statistik master langsung dari DB), tabel 21 rule, arti severity & skor, arti status review.
7. **Master Data** ✅ sebagian — pencarian kode/uraian per bagian, detail status, masa berlaku, pengganti, riwayat versi, daftar penonaktifan; impor CSV & paket uji BPKAD belum.
8. **Pengguna** ✅ — pemberian peran. **Aturan** dan **Pengaturan** lainnya belum.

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
```

- **Frontend/Backend**: Next.js 16 (App Router, tanpa Cache Components karena semua halaman membaca sesi) + TypeScript + Tailwind 4; komponen sendiri bergaya Sneat (bukan shadcn/ui) agar serupa SIAPTUBA.
- **DB**: PostgreSQL 16 (server kantor) + Prisma 7 dengan adapter `@prisma/adapter-pg`; migrasi di `web/prisma/migrations`.
- **Worker**: Python (3.9+; image Docker 3.12) + pdfplumber + psycopg 3. Antrean memakai tabel `documents` (D21): status `DRAFT` diklaim `FOR UPDATE SKIP LOCKED`, kolom `progress` diperbarui per langkah untuk stepper UI, dokumen terkunci > 15 menit ditandai `FAILED`.
- **Penyimpanan file**: folder `UPLOAD_DIR` bersama web & worker (volume Docker); PDF diakses hanya lewat route terautentikasi. S3-compatible di Fase 2.
- **Login**: SSO SIAPTUBA (OAuth2 authorization code ke Passport SIAPTUBA, profil dari `/api/sso/user`); login pengembangan hanya bila `AUTH_DEV_LOGIN=true` dan ditolak di production. Panduan: `docs/integrasi-siaptuba.md`.
- **Deployment**: `docker-compose.yml` (web + worker), PostgreSQL eksternal.
- **Alasan**: ekstraksi tabel PDF jauh lebih andal di Python; sisanya satu bahasa (TypeScript) agar cepat dikembangkan.

---

## 12. Rencana Rilis

| Fase         | Isi                                                                                                                                                                      | Estimasi   | Status                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------ |
| **Sprint 0** | Pipeline master data: manifest → ekstraksi koordinat (C/G/H/J + penonaktifan) → konsolidasi base+patch → CSV/SQLite/JSONL → paket uji BPKAD                              | 2–3 minggu | ✅ selesai (master `provisional`); bonus: prototipe verifikator `verify_dppa.py` + uji regresi   |
| **Fase A**   | Aplikasi web + worker: SSO, unggah, antrean, stepper progres, hasil & skor, review temuan, ekspor Excel, Cara Kerja, Master Data, Pengguna; master di PostgreSQL; Docker | —          | ✅ selesai (2026-11-04); belum: impor penilaian BPKAD, ekspor PDF, highlight baris, layar Aturan |
| **Fase B**   | AI agent pendamping verifikasi (penjelasan temuan, tanya-jawab dokumen, telaah kewajaran) dengan basis pengetahuan master + regulasi                                     | —          | belum mulai                                                                                      |
| **Sprint 1** | (digantikan Fase A) Unggah PDF digital + ekstraksi DPPA + VR-01..VR-07; migrasi master ke PostgreSQL; impor hasil penilaian BPKAD                                        | 2 minggu   | sebagian besar di Fase A                                                                         |
| **Sprint 2** | VR-08..VR-15, laporan & ekspor, review temuan                                                                                                                            | 2 minggu   | —                                                                                                |
| **Sprint 3** | VR-16..VR-21, penampil dokumen, audit log, uji akurasi                                                                                                                   | 2 minggu   | —                                                                                                |
| **Fase 2**   | OCR scan, dashboard, multi-SKPD/multi-pemda, integrasi SIPD                                                                                                              | TBD        | —                                                                                                |

Hasil Sprint 0 (master per 4 November 2026, seluruhnya `provisional`):

| Bagian                | Aktif  | Nonaktif | Konflik |
| --------------------- | ------ | -------- | ------- |
| C sub-kegiatan        | 3.554  | 1.216    | 13      |
| C hierarki            | 960    | 37       | —       |
| G organisasi          | 534    | 6        | —       |
| H sumber pendanaan    | 840    | 200      | —       |
| J rekening (akun 4–6) | 15.391 | 1.005    | —       |

Definisi selesai (DoD) MVP: 20 dokumen uji (10 patuh, 10 bermasalah) diverifikasi dengan hasil sesuai ekspektasi manual, tanpa false negative pada VR-01/VR-02/VR-11. Sampai Fase A, ekstraktor DPPA baru diuji pada 1 dokumen (sampel Tulang Bawang); hasil lewat aplikasi identik dengan prototipe (skor 38, 1 E / 8 W / 2 I).

---

## 13. Risiko & Mitigasi

| Risiko                                                              | Dampak                        | Mitigasi                                                                                                                 |
| ------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Master data tidak lengkap (lampiran perubahan hanya diff)           | Verifikasi tidak akurat       | ✅ Base 2021 + Perubahan I–IV sudah dikonsolidasi; sifat snapshot/diff per bagian di manifest; cakupan ditampilkan di UI |
| Kontradiksi di sumber regulasi (kode aktif sekaligus dinonaktifkan) | Error palsu atau kode lolos   | Status `konflik` → WARNING + rujukan kedua halaman; keputusan akhir oleh BPKAD (D14)                                     |
| Format kode berbeda antar versi regulasi                            | Kode valid dianggap tidak ada | Normalisasi ke format kanonis + simpan `kode_sumber` (D15)                                                               |
| Master belum divalidasi BPKAD                                       | Temuan bersandar data salah   | Paket uji per batch, penanda `master_provisional` di temuan, impor hasil penilaian                                       |
| Ekstraksi PDF SIPD berubah format / variasi tata letak              | Ekstraksi gagal               | Parser berbasis koordinat header + uji regresi berbasis mutasi; kumpulkan ≥ 20 dokumen uji lintas SKPD                   |
| OCR dokumen scan tidak akurat                                       | False positive/negative       | Tandai "perlu review", wajib konfirmasi manusia                                                                          |
| Perubahan regulasi di tengah tahun                                  | Aturan usang                  | Versioning regulasi + tanggal berlaku + peringatan                                                                       |
| Dokumen memuat data sensitif                                        | Kebocoran                     | RBAC, on-prem, enkripsi, retensi terbatas; PDF sumber & hasil tidak disimpan di repositori kode                          |

---

## 14. Keputusan yang Sudah Ditetapkan

| #   | Keputusan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Status                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- |
| D1  | Input MVP: PDF **digital** hasil SIPD (bukan scan)                                                                                                                                                                                                                                                                                                                                                                                                                                                     | ✅ ditetapkan              |
| D2  | Cakupan master: **kabupaten/kota** (C, G, H, J + penonaktifan terkait, termasuk `PENONAKTIFAN_K` sebagai bukti nonaktif rekening akun 4/5/6); lampiran I dan K (LO) ditunda ke Fase 2                                                                                                                                                                                                                                                                                                                  | ✅ ditetapkan              |
| D3  | Single-tenant, satu instance per pemda                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | ✅ ditetapkan              |
| D4  | Stack: Next.js + PostgreSQL + worker Python                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ✅ ditetapkan              |
| D5  | Deployment on-prem (Docker)                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ✅ ditetapkan              |
| D6  | Peran MVP: admin + verifikator                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | ✅ ditetapkan              |
| D7  | Output: Excel + PDF                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | ✅ ditetapkan              |
| D8  | Tanpa koreksi otomatis dokumen                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | ✅ ditetapkan              |
| D9  | Integrasi SIPD ditunda ke Fase 2                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | ✅ ditetapkan              |
| D10 | **Tidak ada split fisik PDF**; memakai scope manifest + rentang halaman                                                                                                                                                                                                                                                                                                                                                                                                                                | ✅ ditetapkan              |
| D11 | Konsolidasi base 2021 + perubahan 2023→2026, **versi terbaru menang**, penonaktifan akumulatif. Sifat sumber ditetapkan per dokumen × bagian di manifest: **C dan G = snapshot penuh** (kode yang hilang dari snapshot berikutnya otomatis nonaktif); **H dan J = diff/parsial** pada perubahan (kode tidak hilang karena tidak disebut ulang; status nonaktif hanya dari `PENONAKTIFAN_H`/`PENONAKTIFAN_K` eksplisit), dengan pengecualian yang dicatat di manifest (base 2021 dan H 2024 = snapshot) | ✅ ditetapkan              |
| D12 | **Validasi master oleh BPKAD**, status per baris `provisional/verified/rejected`                                                                                                                                                                                                                                                                                                                                                                                                                       | ✅ ditetapkan              |
| D13 | Urutan versi: 1317/2023 = I, 3406/2024 = II, 2850/2025 = III, 861/2026 = IV                                                                                                                                                                                                                                                                                                                                                                                                                            | ✅ ditetapkan              |
| D14 | Kode yang tercantum aktif di lampiran pemutakhiran **dan** di lampiran penonaktifan pada dokumen yang sama diberi status master **`konflik`**; rule engine menghasilkan **WARNING** "perlu konfirmasi BPKAD". Kasus nyata: 13 sub-kegiatan program `3.29.05` di Kepmendagri 900.1-861/2026 (Lampiran I.C hal. 2010–2021 vs II.C hal. 2680–2681), terverifikasi visual                                                                                                                                  | ✅ ditetapkan (2026-11-04) |
| D15 | Format kanonis kode rekening/sumber dana mengikuti SIPD dengan lebar segmen `1.1.2.2.3.5` (mis. `5.1.02.02.001.00046`). Lampiran 2021–2024 dan daftar penonaktifan memakai lebar `2/4` (mis. `5.1.02.02.01.0046`), H sebelum 2024 tanpa padding; semuanya dinormalisasi saat konsolidasi, kode asli disimpan di `kode_sumber`                                                                                                                                                                          | ✅ diterapkan (Sprint 0)   |
| D16 | VR-02 tetap **Error** walaupun dokumen disusun sebelum penonaktifan berlaku (kode aktif pada tanggal dokumen, nonaktif pada tanggal acuan); pesan temuan menjelaskan kondisi tanggal tersebut dan kewajiban penyesuaian pada pergeseran/perubahan berikutnya. VR-21 (Error) tetap untuk dokumen yang disusun pada/setelah penonaktifan                                                                                                                                                                 | ✅ ditetapkan (2026-11-04) |
| D17 | Selama tahap uji coba, rule engine memakai master `provisional` (dengan penanda `master_provisional` pada temuan); fokus uji coba adalah alur berjalan dan hasil sesuai ekspektasi. Kebenaran isi master diuji bersama BPKAD                                                                                                                                                                                                                                                                           | ✅ ditetapkan (2026-11-04) |
| D18 | Kode pengganti sub-kegiatan nonaktif ditentukan **heuristik** selama uji coba: `kode_pengganti` di master bila terisi, selain itu sub-kegiatan aktif dengan indikator identik dalam kegiatan yang sama. Hasil heuristik ditinjau bersama BPKAD; pemetaan resmi (bila ada) menggantikannya                                                                                                                                                                                                              | ✅ ditetapkan (2026-11-04) |
| D19 | Skor kepatuhan selama uji coba: `max(0, 100 − 20·E − 5·W − 1·I)`, hanya temuan `OPEN`/`ACCEPT` yang dihitung (§7.6); bobot dapat dievaluasi ulang setelah 20 dokumen uji                                                                                                                                                                                                                                                                                                                               | ✅ ditetapkan (2026-11-04) |
| D20 | Aplikasi **terpisah** dari SIAPTUBA (repo `verifikasi-rka`, stack D4), didaftarkan di SIAPTUBA sebagai **sub-modul eksternal BPKAD** dan memakai **SSO SIAPTUBA**; peran dikelola di aplikasi ini                                                                                                                                                                                                                                                                                                      | ✅ ditetapkan (2026-11-04) |
| D21 | Database aplikasi di PostgreSQL server kantor (`verifikasi_rka`, akses via VPN); antrean worker memakai tabel `documents`, tanpa Redis                                                                                                                                                                                                                                                                                                                                                                 | ✅ ditetapkan (2026-11-04) |
| D22 | **Jenis dokumen pilihan pengguna menentukan profil ekstraksi** (tanpa deteksi otomatis): `DPA` (DPA, Perubahan DPA, DPPA pergeseran) atau `RKA` (RKA-Belanja SKPD murni/perubahan). Pilihan divalidasi: label khas profil dan tahun anggaran di kop wajib cocok, jika tidak proses berhenti dengan pesan untuk mengunggah ulang | ✅ ditetapkan (2026-11-05) |
| D23 | Ekstraksi **hybrid**: lokal berbasis sel tabel lebih dulu; bila gagal atau tidak lolos pemeriksaan konsistensi, dikirim ke AI lewat endpoint baru di **nawasena-chat-agent** (bukan turunan `verifikasiDokumen.ts`). Hasil AI wajib lolos grounding (angka/kode ada di teks PDF) dan rekonsiliasi sebelum dipakai. Pengiriman dokumen ke penyedia AI diizinkan | ✅ ditetapkan (2026-11-05); fallback AI **ditunda**: korpus 31 dokumen dan 10 DPA unggahan uji lolos ekstraksi lokal. Dibangun bila ada dokumen yang gagal lokal/tidak konsisten (format baru, cetakan berbeda) |
| D24 | Kalibrasi rule: **SSH belum termasuk PPN**, jadi VR-17 tetap Warning untuk jasa pihak ketiga yang objek PPN; rekening bukan objek PPN (honorarium & jasa tenaga perorangan, PPPK, iuran jaminan, pajak/bea, tagihan utilitas) dikecualikan lewat kamus `ppn_bukan_objek`. **Potongan skor dibatasi per rule per dokumen**: Warning maks. 15, Info maks. 3, Error tanpa batas. **VR-16** dikecualikan untuk belanja pegawai (5.1.01), hibah (5.1.05), bansos (5.1.06); pada belanja barang (5.1.02.01) spesifikasi yang mengulang uraian cukup Info (kamus `spesifikasi`). ORG dibiarkan seperti semula | ✅ ditetapkan (2026-11-05) |

### Pertanyaan yang Masih Terbuka

1. Apakah laporan harus mengikuti format resmi tertentu (mis. kertas kerja pemeriksaan BPKAD)?
2. Apakah diperlukan dukungan multi-tahun anggaran dan perbandingan antar tahun?
3. Apakah ada API SIPD yang tersedia untuk integrasi Fase 2?

---

## 15. Glosarium

| Istilah         | Arti                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------- |
| RKA-SKPD        | Rencana Kerja dan Anggaran Satuan Kerja Perangkat Daerah                                                 |
| DPA / DPPA      | Dokumen Pelaksanaan Anggaran / Dokumen Pelaksanaan Perubahan Anggaran                                    |
| KKN             | Klasifikasi, Kodefikasi, dan Nomenklatur                                                                 |
| Sub kegiatan    | Unit terkecil nomenklatur perencanaan (kode 6 segmen)                                                    |
| Rekening        | Kode akun keuangan daerah (6 segmen: akun.kelompok.jenis.objek.rincian.sub; lebar kanonis `1.1.2.2.3.5`) |
| Penonaktifan    | Daftar kode/nomenklatur yang tidak boleh dipakai lagi (Lampiran II)                                      |
| Snapshot / diff | Sifat lampiran: daftar lengkap (absen = nonaktif) / hanya baris baru-berubah (absen ≠ nonaktif)          |
| Konflik         | Status master untuk kode yang di sumber tercantum aktif sekaligus dinonaktifkan                          |
| Tanggal acuan   | Tanggal status master yang dipakai verifikasi (default: hari verifikasi); dibedakan dari tanggal dokumen |
| Provisional     | Baris master hasil ekstraksi yang belum dinilai BPKAD                                                    |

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
