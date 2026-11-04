# PRD — Aplikasi Verifikasi RKA/DPPA

| Field               | Nilai                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| Nama produk (kerja) | **Verifikasi RKA**                                                                             |
| Versi dokumen       | 0.1 (draft untuk tinjauan)                                                                     |
| Tanggal             | 3 November 2026                                                                                |
| Status              | **Draft — menunggu review**                                                                    |
| Pemilik produk      | _(isi nama)_                                                                                   |
| Dokumen acuan       | `docs/ringkasan-sumber-dokumen.md`, Kepmendagri 900.1-861/2026, contoh DPPA Kab. Tulang Bawang |

> Dokumen ini adalah draft. Bagian **§14 Asumsi & Keputusan** memuat hal-hal yang perlu Anda konfirmasi sebelum masuk desain teknis.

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

| Metrik                                         | Target MVP                                      |
| ---------------------------------------------- | ----------------------------------------------- |
| Waktu verifikasi 1 DPPA (≤10 hlm, PDF digital) | < 1 menit                                       |
| Presisi ekstraksi angka (vol/harga/jumlah)     | ≥ 99%                                           |
| Presisi ekstraksi teks nomenklatur             | ≥ 98% (PDF digital), ≥ 95% (scan, wajib review) |
| Recall rule kode tidak aktif                   | 100% (tidak boleh lolos)                        |
| Temuan memiliki rujukan baris + regulasi       | 100%                                            |
| False positive pada dokumen patuh              | ≤ 2%                                            |

---

## 3. Pengguna & Peran

| Persona                             | Kebutuhan utama                                                  |
| ----------------------------------- | ---------------------------------------------------------------- |
| **Verifikator** (inspektorat/BPKAD) | Unggah dokumen, lihat temuan, beri catatan, ekspor laporan       |
| **Operator SKPD**                   | Unggah dokumen sendiri, lihat temuan, perbaiki lalu unggah ulang |
| **Admin**                           | Kelola master regulasi, aturan, pengguna, dan log                |
| **Pimpinan** (opsional)             | Dashboard ringkas & rekap kepatuhan                              |

Peran MVP: `admin`, `verifikator`. `operator` dan `pimpinan` masuk Fase 2.

---

## 4. Ruang Lingkup

### 4.1 Termasuk (MVP)

- **Tahap 0 — Master data kabupaten/kota** (prasyarat, dikerjakan lebih dulu):
  - Sumber: Kepmendagri 050-5889/2021 (master dasar) + Perubahan I (900.1.15.5-1317/2023), II (900.1.15.5-3406/2024), III (900.1-2850/2025), IV (900.1-861/2026).
  - Cakupan: **C** (sub-kegiatan kab/kota), **G** (organisasi kab/kota), **H** (sumber pendanaan), **J** (rekening anggaran/LRA), dan seluruh **penonaktifan** terkait.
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

Status dokumen: `DRAFT → EXTRACTING → EXTRACTED → VALIDATED → REVIEWED → FINAL`, dengan `FAILED` untuk kegagalan ekstraksi.

---

## 6. Kebutuhan Fungsional

### FR-01 Unggah dokumen

- Menerima PDF ≤ 25 MB; deteksi otomatis apakah ada text layer.
- Hitung SHA-256, simpan file asli (immutable), tolak duplikat dengan peringatan.
- Metadata wajib: tahun anggaran, jenis dokumen (DPPA/RKA/DPA), SKPD (boleh auto-deteksi dari header).

**AC**: file tanpa text layer → status `EXTRACTED_NEEDS_REVIEW` + pesan "dokumen scan, akurasi ekstraksi tidak dijamin".

### FR-02 Ekstraksi terstruktur

- Ekstrak: nomor dokumen, urusan, bidang, program, kegiatan, sub kegiatan, organisasi/unit, sumber dana, lokasi, waktu, alokasi tahun-1/tahun/tahun+1.
- Ekstrak tabel indikator (capaian, masukan, keluaran, hasil) sebelum/setelah.
- Ekstrak baris belanja: kode rekening, uraian, koefisien, satuan, harga, PPN, jumlah, nilai sebelum/setelah, selisih.
- Ekstrak rekap per sub kegiatan/SKPD dan rencana realisasi bulanan.
- Simpan `page_number` + `row_index` untuk setiap nilai (traceability).

**AC**: semua kode 6 segmen di dokumen berhasil diparse; total halaman diproses; nilai rupiah tersimpan sebagai integer.

### FR-03 Pencocokan master

- Cocokkan kode sub-kegiatan, kode rekening, dan sumber dana ke master sesuai **tanggal dokumen**.
- Bedakan hasil: `VALID`, `TIDAK_DITEMUKAN`, `NONAKTIF`, `NOMENKLATUR_BERBEDA`.

**AC**: kode yang ada di daftar penonaktifan **selalu** menghasilkan temuan `ERROR` (bukan warning).

### FR-04 Rule engine

- Aturan bersifat deklaratif, ber-versi, dan dapat diaktifkan/nonaktifkan oleh admin.
- Setiap temuan menyimpan: rule_id, severity, pesan, nilai diharapkan, nilai aktual, rujukan regulasi (bagian + halaman), lokasi baris.

### FR-05 Review & keputusan

- Verifikator dapat menandai temuan: `ACCEPT` (temuan valid), `OVERRIDE` (diabaikan), `FALSE_POSITIVE`.
- Wajib catatan untuk `OVERRIDE` dan `FALSE_POSITIVE`.
- Skor kepatuhan dihitung ulang setelah review.

### FR-06 Laporan

- Ringkasan: jumlah temuan per severity, skor kepatuhan, daftar kode nonaktif yang dipakai.
- Detail: tabel temuan dengan tautan ke baris dokumen.
- Ekspor Excel (semua temuan) dan PDF (ringkasan + detail terpilih).

### FR-07 Manajemen master regulasi

**FR-07a Ingest & scope manifest**

- Sistem menyimpan daftar dokumen regulasi + SHA-256 + tanggal berlaku.
- Setiap dokumen memiliki _scope manifest_: bagian (C/G/H/J/penonaktifan) + rentang halaman + level (kab/kota/all).
- Ekstraksi **hanya** membaca halaman dalam manifest; **tidak ada split/pemotongan PDF**.
- Halaman rujukan yang disimpan adalah **halaman asli** dokumen.

**FR-07b Ekstraksi & konsolidasi**

- Ekstraksi tabel berbasis koordinat (bukan teks linier) untuk 9 kolom: kode, bidang urusan, program, kegiatan, sub kegiatan, nomenklatur, kinerja, indikator, satuan.
- Untuk setiap baris disimpan: `kode`, `uraian`, `kinerja`, `indikator`, `satuan`, `status`, `versi_regulasi`, `sumber_halaman`, `confidence`.
- Konsolidasi: base 2021 → patch 2023 → 2024 → 2025 → 2026, **versi terbaru menang**; kode pada daftar penonaktifan ditandai `nonaktif` dan tidak dihapus.
- Sifat sumber berbeda per bagian dan harus dihormati: **C/G berupa snapshot penuh** (kode yang absen dari snapshot terbaru = nonaktif, dengan bukti `PENONAKTIFAN_C` bila ada); **H/J berupa diff** (akumulatif — absen dari dokumen berikutnya bukan bukti nonaktif; hanya `PENONAKTIFAN_H`/`PENONAKTIFAN_K` yang menonaktifkan).
- Daftar penonaktifan bersifat **kumulatif** (tahun berikutnya mengulang entri lama); bukti diambil dari kemunculan pertama setelah snapshot terakhir kode tersebut.
- Setiap perubahan menyimpan riwayat (`berlaku_mulai`, `berlaku_sampai`, `versi_regulasi`).

**FR-07c Validasi BPKAD**

- Setiap baris master punya `status_validasi`: `provisional | verified | rejected`, plus `verified_by`, `verified_at`, `catatan`.
- Sistem menghasilkan **paket uji** per batch: (a) Excel baris sampel + kolom penilaian, (b) PDF berisi hanya halaman sumber baris sampel.
- Strategi sampel: 100% baris ber-`confidence` rendah/anomali, 100% kode penonaktifan terbaru, acak 2% per bagian (min. 100 baris).
- Master hanya boleh dipakai rule engine berstatus `verified` (baris `provisional` memicu temuan severity `INFO`).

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

| ID    | Aturan                                                                                                     | Severity | Rujukan                             |
| ----- | ---------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------- |
| VR-01 | Kode sub-kegiatan harus ada di master yang berlaku pada tanggal dokumen                                    | E        | Lampiran I.B/I.C                    |
| VR-02 | Kode sub-kegiatan tidak boleh termasuk daftar penonaktifan yang berlaku                                    | E        | Lampiran II.B/II.C + Diktum KEEMPAT |
| VR-03 | Nomenklatur sub-kegiatan harus identik dengan master (setelah normalisasi spasi, tanda baca, kapitalisasi) | E        | Lampiran I.B/I.C                    |
| VR-04 | Hierarki kode konsisten: urusan→bidang→program→kegiatan→sub kegiatan (tidak boleh lintas program)          | E        | Lampiran I.B/I.C                    |
| VR-05 | Kode rekening harus ada di master rekening anggaran dan berjenis belanja (akun 5) untuk baris belanja      | E        | Lampiran I.J                        |
| VR-06 | Nomenklatur rekening sesuai master (deteksi typo, mis. "Bussines")                                         | W        | Lampiran I.J                        |
| VR-07 | Sumber dana harus ada di master sumber pendanaan dan konsisten dengan sub kegiatan                         | E        | Lampiran I.H                        |

### 7.2 Kinerja & indikator

| ID    | Aturan                                                                                | Severity | Rujukan          |
| ----- | ------------------------------------------------------------------------------------- | -------- | ---------------- |
| VR-08 | Indikator, tolak ukur, dan satuan sub-kegiatan sesuai master                          | W        | Lampiran I.B/I.C |
| VR-09 | Indikator capaian/masukan/keluaran/hasil terisi; target tidak kosong                  | W        | Format DPPA      |
| VR-10 | Satuan target konsisten dengan satuan indikator (mis. "Layanan", "Persen", "Dokumen") | W        | Lampiran I.B/I.C |

### 7.3 Konsistensi & aritmatika

| ID    | Aturan                                                                                       | Severity | Rujukan     |
| ----- | -------------------------------------------------------------------------------------------- | -------- | ----------- |
| VR-11 | `jumlah = koefisien × harga × (1 + PPN)` untuk setiap baris                                  | E        | Format DPPA |
| VR-12 | Jumlah baris = total sub kegiatan; total sub kegiatan = total SKPD                           | E        | Format DPPA |
| VR-13 | Kolom sebelum/setelah: `selisih = setelah − sebelum` dan total bertambah/berkurang konsisten | E        | Format DPPA |
| VR-14 | Rekap rencana realisasi bulanan = total alokasi                                              | E        | Format DPPA |
| VR-15 | Tidak ada baris duplikat (kode + uraian + nilai identik)                                     | W        | —           |

### 7.4 Kewajaran substansi (soft rules)

| ID    | Aturan                                                                                                                           | Severity | Rujukan               |
| ----- | -------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------- |
| VR-16 | Spesifikasi item wajib ada dan tidak sekadar mengulang uraian                                                                    | W        | Format DPPA           |
| VR-17 | PPN 0% pada jasa pihak ketiga perlu justifikasi                                                                                  | W        | Ketentuan perpajakan  |
| VR-18 | Uraian item tidak lazim untuk objek belanja (mis. langganan AI pada "Jasa Konversi Aplikasi") — berbasis kamus/daftar kata kunci | W        | Kamus internal        |
| VR-19 | Realisasi 100% pada satu bulan untuk belanja jasa 12 bulan → indikasi perencanaan kas tidak wajar                                | I        | Praktik baik          |
| VR-20 | Nilai "Alokasi Tahun-1" = 0 padahal ada realisasi/riwayat                                                                        | I        | Format DPPA           |
| VR-21 | Tanggal dokumen vs masa berlaku master: peringatkan bila dokumen disusun setelah tanggal perubahan tetapi memakai kode lama      | E        | Diktum KEEMPAT/KEENAM |

> VR-18 menggunakan kamus kata kunci yang dapat diperluas admin (contoh awal: `chatgpt`, `openai`, `langganan ai`, `netflix`, `spotify`).

---

## 8. Data Model (konseptual)

```
regulation (id, nomor, judul, tanggal_ditetapkan, berlaku_mulai, file_pdf, hash)
master_subkegiatan (id, kode, urusan, bidang, program, kegiatan, nomenklatur,
                    kinerja, indikator, satuan, status[aktif|nonaktif],
                    berlaku_mulai, berlaku_sampai, regulation_id, sumber_halaman)
master_rekening (id, kode, akun, kelompok, jenis, objek, rincian, sub, uraian,
                 status, berlaku_mulai, regulation_id, sumber_halaman)
master_sumber_dana (id, kode, uraian, status, regulation_id, sumber_halaman)

document (id, jenis, tahun_anggaran, nomor, tanggal, skpd, file_path, hash,
          status, uploaded_by, created_at, rule_version)
document_indicator (id, document_id, level[capaian|masukan|keluaran|hasil],
                    indikator, tolak_ukur_sebelum, target_sebelum,
                    tolak_ukur_setelah, target_setelah)
document_line (id, document_id, page, row_index, kode_subkegiatan, kode_rekening,
               uraian, spesifikasi, volume, satuan, harga, ppn_persen,
               jumlah_sebelum, jumlah_setelah, selisih, sumber_dana)
document_total (id, document_id, level, label, nilai)
finding (id, document_id, document_line_id, rule_id, severity, message,
         expected, actual, ref_regulation, ref_page, status[OPEN|ACCEPT|OVERRIDE|FP],
         note, reviewed_by, reviewed_at)
audit_log (id, actor, action, entity, entity_id, payload, created_at)
```

Catatan:

- Semua nilai uang disimpan sebagai **integer rupiah** (hindari floating point).
- Teks master disimpan **apa adanya** + kolom `normalized` untuk pencocokan.
- Kolom `berlaku_mulai/berlaku_sampai` memungkinkan satu kode punya beberapa versi.

---

## 9. UX / Layar

1. **Beranda** — daftar dokumen, status, skor; tombol unggah.
2. **Unggah** — drag & drop, pilih tahun/jenis/SKPD, progres ekstraksi.
3. **Ringkasan Verifikasi** — kartu skor, jumlah temuan per severity, kode nonaktif yang dipakai, ekspor.
4. **Detail Temuan** — tabel temuan (filter severity/rule), panel kanan: detail + rujukan + aksi review.
5. **Penampil Dokumen** — PDF di kiri, baris ter-highlight di kanan (sync saat klik temuan).
6. **Master Data** — daftar kode, pencarian, status aktif/nonaktif, riwayat versi, impor CSV.
7. **Aturan** — daftar rule, aktif/nonaktif, ambang, kamus kata kunci.
8. **Pengaturan** — pengguna, peran, logo instansi, format laporan.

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

## 11. Arsitektur & Teknologi (usulan)

```
[Next.js + TypeScript]  ──REST/Server Actions──  [API/Backend]
        │                                              │
        │                                       [PostgreSQL]
        │                                              │
        └──────────────► [Worker Ekstraksi (Python)] ◄─┘
                          pdfplumber / PyMuPDF
                          (koordinat tabel, OCR opsional)
```

- **Frontend/Backend**: Next.js (App Router) + TypeScript + Tailwind + shadcn/ui.
- **DB**: PostgreSQL + Prisma.
- **Worker**: Python 3.12 + pdfplumber/PyMuPDF untuk ekstraksi koordinat; antrean sederhana (Redis/BullMQ atau tabel job).
- **Penyimpanan file**: volume lokal (MVP), S3-compatible (Fase 2).
- **Alasan**: ekstraksi tabel PDF jauh lebih andal di Python; sisanya satu bahasa (TypeScript) agar cepat dikembangkan.

> Alternatif: seluruhnya TypeScript (pdfjs-dist + kustom parser) — lebih sederhana untuk deployment, tetapi akurasi tabel lebih rendah.

---

## 12. Rencana Rilis

| Fase         | Isi                                                                                                                                         | Estimasi   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| **Sprint 0** | Pipeline master data: manifest → ekstraksi koordinat (C/G/H/J + penonaktifan) → konsolidasi base+patch → CSV/SQLite/JSONL → paket uji BPKAD | 2–3 minggu |
| **Sprint 1** | Unggah PDF digital + ekstraksi DPPA + VR-01..VR-07                                                                                          | 2 minggu   |
| **Sprint 2** | VR-08..VR-15, laporan & ekspor, review temuan                                                                                               | 2 minggu   |
| **Sprint 3** | VR-16..VR-21, penampil dokumen, audit log, uji akurasi                                                                                      | 2 minggu   |
| **Fase 2**   | OCR scan, dashboard, multi-SKPD/multi-pemda, integrasi SIPD                                                                                 | TBD        |

Definisi selesai (DoD) MVP: 20 dokumen uji (10 patuh, 10 bermasalah) diverifikasi dengan hasil sesuai ekspektasi manual, tanpa false negative pada VR-01/VR-02/VR-11.

---

## 13. Risiko & Mitigasi

| Risiko                                          | Dampak                  | Mitigasi                                                                               |
| ----------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------- |
| Master data tidak lengkap (lampiran hanya diff) | Verifikasi tidak akurat | Kumpulkan 050-5889/2021 + Perubahan I–IV atau ekspor SIPD; tandai cakupan master di UI |
| Ekstraksi PDF SIPD berubah format               | Ekstraksi gagal         | Parser berbasis konfigurasi kolom + uji regresi per format                             |
| OCR dokumen scan tidak akurat                   | False positive/negative | Tandai "perlu review", wajib konfirmasi manusia                                        |
| Perubahan regulasi di tengah tahun              | Aturan usang            | Versioning regulasi + tanggal berlaku + peringatan                                     |
| Dokumen memuat data sensitif                    | Kebocoran               | RBAC, on-prem, enkripsi, retensi terbatas                                              |

---

## 14. Keputusan yang Sudah Ditetapkan

| #   | Keputusan                                                                                                                                                                                                                                                                                                                                                              | Status        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| D1  | Input MVP: PDF **digital** hasil SIPD (bukan scan)                                                                                                                                                                                                                                                                                                                     | ✅ ditetapkan |
| D2  | Cakupan master: **kabupaten/kota** (C, G, H, J + penonaktifan terkait, termasuk `PENONAKTIFAN_K` sebagai bukti nonaktif rekening); lampiran I dan K (LO) ditunda ke Fase 2                                                                                                                                                                                             | ✅ ditetapkan |
| D3  | Single-tenant, satu instance per pemda                                                                                                                                                                                                                                                                                                                                 | ✅ ditetapkan |
| D4  | Stack: Next.js + PostgreSQL + worker Python                                                                                                                                                                                                                                                                                                                            | ✅ ditetapkan |
| D5  | Deployment on-prem (Docker)                                                                                                                                                                                                                                                                                                                                            | ✅ ditetapkan |
| D6  | Peran MVP: admin + verifikator                                                                                                                                                                                                                                                                                                                                         | ✅ ditetapkan |
| D7  | Output: Excel + PDF                                                                                                                                                                                                                                                                                                                                                    | ✅ ditetapkan |
| D8  | Tanpa koreksi otomatis dokumen                                                                                                                                                                                                                                                                                                                                         | ✅ ditetapkan |
| D9  | Integrasi SIPD ditunda ke Fase 2                                                                                                                                                                                                                                                                                                                                       | ✅ ditetapkan |
| D10 | **Tidak ada split fisik PDF**; memakai scope manifest + rentang halaman                                                                                                                                                                                                                                                                                                | ✅ ditetapkan |
| D11 | Konsolidasi base 2021 + perubahan 2023→2026, **versi terbaru menang**, penonaktifan akumulatif. Sifat sumber per bagian: **C dan G = snapshot penuh** (kode yang hilang dari snapshot berikutnya otomatis nonaktif); **H dan J = diff/parsial** (kode tidak hilang karena tidak disebut ulang; status nonaktif hanya dari `PENONAKTIFAN_H`/`PENONAKTIFAN_K` eksplisit) | ✅ ditetapkan |
| D12 | **Validasi master oleh BPKAD**, status per baris `provisional/verified/rejected`                                                                                                                                                                                                                                                                                       | ✅ ditetapkan |
| D13 | Urutan versi: 1317/2023 = I, 3406/2024 = II, 2850/2025 = III, 861/2026 = IV                                                                                                                                                                                                                                                                                            | ✅ ditetapkan |

### Pertanyaan yang Masih Terbuka

1. Apakah laporan harus mengikuti format resmi tertentu (mis. kertas kerja pemeriksaan BPKAD)?
2. Apakah diperlukan dukungan multi-tahun anggaran dan perbandingan antar tahun?
3. Apakah ada API SIPD yang tersedia untuk integrasi Fase 2?

---

## 15. Glosarium

| Istilah      | Arti                                                                        |
| ------------ | --------------------------------------------------------------------------- |
| RKA-SKPD     | Rencana Kerja dan Anggaran Satuan Kerja Perangkat Daerah                    |
| DPA / DPPA   | Dokumen Pelaksanaan Anggaran / Dokumen Pelaksanaan Perubahan Anggaran       |
| KKN          | Klasifikasi, Kodefikasi, dan Nomenklatur                                    |
| Sub kegiatan | Unit terkecil nomenklatur perencanaan (kode 6 segmen)                       |
| Rekening     | Kode akun keuangan daerah (6 segmen: akun.kelompok.jenis.objek.rincian.sub) |
| Penonaktifan | Daftar kode/nomenklatur yang tidak boleh dipakai lagi (Lampiran II)         |

---

### Lampiran A — Pemetaan sumber aturan

| Rule         | Sumber                                                                |
| ------------ | --------------------------------------------------------------------- |
| VR-01–VR-04  | Lampiran I.B (hal. 7–1222), I.C (hal. 1223–2219)                      |
| VR-02, VR-21 | Lampiran II.B (hal. 2399–2561), II.C (hal. 2562–2684); Diktum KEEMPAT |
| VR-05, VR-06 | Lampiran I.J (hal. 2312–2357)                                         |
| VR-07        | Lampiran I.H (hal. 2220–2240)                                         |
| VR-11–VR-20  | Format DPPA (contoh: `5.16 Koordinasi Pemanfaatan Portal...pdf`)      |

### Lampiran B — Contoh keluaran temuan

| Baris | Kode                | Rule  | Severity | Pesan                                                                                               |
| ----- | ------------------- | ----- | -------- | --------------------------------------------------------------------------------------------------- |
| 12    | 2.16.03.2.02.0025   | VR-02 | E        | Kode dinonaktifkan sejak 7 Mei 2026. Pengganti: 2.16.03.2.02.0042.                                  |
| 14    | 5.1.02.02.001.00046 | VR-06 | W        | Uraian "WhatsApp Bussines" — kemungkinan typo; master: "Business".                                  |
| 14    | 5.1.02.02.001.00046 | VR-17 | W        | PPN 0% pada jasa pihak ketiga; lampirkan dasar pembebasan.                                          |
| 14    | 5.1.02.02.001.00046 | VR-18 | W        | Uraian "Layanan AI ChatGPT Plus" tidak lazim untuk objek "Jasa Konversi Aplikasi/Sistem Informasi". |
