# Ringkasan Dokumen Sumber — Proyek Verifikasi RKA

Dibuat: 3 November 2026
Sumber: dua PDF di root proyek (`verifikasi-rka/`)

| # | Dokumen | Halaman | Jenis |
|---|---------|---------|-------|
| 1 | `Kepmendagri No 900.1-861 Tahun 2026 ... Perubahan Keempat Kepmendagri 050-5889 Tahun 2021.pdf` | 2.684 | Regulasi (scan) + lampiran tabel |
| 2 | `5.16 Koordinasi Pemanfaatan Portal Pelayanan Pemerintah Daerah Yang Terintegrasi.pdf` | 3 | Contoh DPPA APBD Perubahan 2026 (Kab. Tulang Bawang) |

Hasil ekstraksi teks mentah ada di `extracted/` (`kepmendagri.txt`, `contoh-dppa.txt`).

---

## 1. Kepmendagri No. 900.1-861 Tahun 2026

### 1.1 Identitas

- **Judul**: Perubahan Keempat atas Keputusan Menteri Dalam Negeri Nomor 050-5889 Tahun 2021 tentang Hasil Verifikasi, Validasi, dan Inventarisasi Pemutakhiran Klasifikasi, Kodefikasi, dan Nomenklatur Perencanaan Pembangunan dan Keuangan Daerah.
- **Ditetapkan**: Jakarta, **7 Mei 2026** oleh Menteri Dalam Negeri (Muhammad Tito Karnavian).
- **Berlaku**: sejak tanggal ditetapkan (Diktum KEENAM).
- **Perubahan sebelumnya**: terakhir Perubahan Ketiga, Kepmendagri No. 900.1-2850 Tahun 2025.
- **Rujukan utama**: Permendagri No. 90 Tahun 2019 (Pasal 6 dan Lampiran Huruf A angka 4) — pemutakhiran dilakukan elektronik melalui SIPD.

### 1.2 Diktum penting

| Diktum | Isi ringkas |
|--------|-------------|
| KESATU | Menetapkan perubahan hasil verifikasi/validasi/inventarisasi sebagaimana Lampiran (bagian tak terpisahkan). |
| KEDUA | Cakupan perubahan: koreksi salah ketik; perubahan **kodefikasi, nomenklatur, kinerja, indikator, satuan**; **penambahan** klasifikasi/kodefikasi/nomenklatur keuangan daerah; dan **penonaktifan**. |
| KETIGA | Pemutakhiran dilakukan terpusat di Kemendagri bersama K/L sesuai usulan pemda dan perubahan kebijakan/peraturan. |
| KEEMPAT | **Masa berlaku penonaktifan**: (a) perencanaan pembangunan → dokumen perencanaan **2026**; (b) keuangan daerah → penganggaran **2026 dan 2027**; (c) keterbandingan laporan keuangan → laporan keuangan **2027 dan 2028**. |
| KELIMA | Data dimasukkan ke database klasifikasi/kodefikasi/nomenklatur di **SIPD** dan akan diakomodasi pada perubahan Lampiran Permendagri 90/2019. |
| KEENAM | Berlaku pada tanggal ditetapkan. |

### 1.3 Struktur Lampiran (2.678 halaman, hal. 7–2684)

Halaman 1–6 adalah badan keputusan (scan tanpa lapisan teks); Lampiran dimulai hal. 7.

| Bagian | Halaman | Isi | Jumlah baris (dari ekstraksi) |
|--------|---------|-----|-------------------------------|
| **I. PEMUTAKHIRAN** | 7–2398 | | |
| B. Perencanaan pembangunan — **Provinsi** | 7–1222 | KODE · BIDANG URUSAN/URUSAN/UNSUR · PROGRAM · KEGIATAN · SUB KEGIATAN · NOMENKLATUR · KINERJA · INDIKATOR · SATUAN | **4.099** sub-kegiatan; 954 kegiatan; 216 program; urusan 1–9 |
| C. Perencanaan pembangunan — **Kabupaten/Kota** | 1223–2219 | idem, level kab/kota | **3.452** sub-kegiatan; 699 kegiatan; 188 program; urusan 1–9 |
| H. **Sumber Pendanaan** | 2220–2240 | Kelompok · Jenis · Objek · Rincian · Sub Rincian · Uraian Akun | **293** akun (kelompok 1–2) |
| I. **Rekening–Neraca** | 2241–2311 | idem | **453** akun (kelompok 1–2) |
| J. **Rekening–Penyusunan Anggaran dan Laporan Realisasi** | 2312–2357 | idem | **543** akun (akun 4, 5, 6) |
| K. **Rekening–Laporan Operasional (LO)** | 2358–2398 | idem | **331** akun (akun 7, 8) |
| **II. PENONAKTIFAN** | 2399–2684 | | |
| B. Penonaktifan — **Provinsi** | 2399–2561 | KODE · NOMENKLATUR URUSAN · KINERJA · INDIKATOR · SATUAN | **1.548** kode sub-kegiatan |
| C. Penonaktifan — **Kabupaten/Kota** | 2562–2684 | idem | **1.223** kode sub-kegiatan |

**Catatan penting soal cakupan**:

1. Lampiran ini hanya memuat bagian **B, C, H, I, J, K**. Bagian **A (nasional)** dan **D–G** tidak dimuat — konsisten dengan sifat dokumen sebagai *perubahan*.
2. Lampiran bersifat **diff, bukan salinan penuh**. Yang dicetak hanya baris yang **berubah/ditambah** (termasuk baris header program dan kegiatan). Bukti: pada program `2.16.03` kegiatan `2.02` hanya dimuat 7 sub-kegiatan (`0035, 0038, 0040, 0041, 0042, 0043, 0044`), sedangkan sub-kegiatan lain tidak muncul karena tidak berubah. Jadi angka 4.099/3.452 di atas = **jumlah baris yang berubah/ditambah**, bukan total master.
3. Konsekuensinya, dokumen ini **bukan master lengkap**; master penuh tetap Kepmendagri 050-5889/2021 + seluruh perubahannya (I–IV).

Contoh isi penonaktifan: `1.01.02.1.01.0002 — Penambahan Ruang Kelas Baru` (provinsi), dengan indikator/satuan yang dinonaktifkan.

### 1.4 Format kode yang dipakai

Kode sub-kegiatan 6 segmen: `urusan.bidang.program.kegiatan.subkegiatan`
contoh: `2.16.03.2.02.0025` → urusan 2, bidang 16, program 03, kegiatan 2.02, sub-kegiatan 0025.

Kode rekening keuangan 6 segmen: `akun.kelompok.jenis.objek.rincian.sub`
contoh: `5.1.02.02.001.00046` (akun 5 = belanja).

### 1.5 Catatan kualitas data (penting untuk implementasi)

1. **Scan, bukan PDF digital** (Epson Scan 2). Halaman 1–6 **tanpa lapisan teks**; hal. 7+ punya lapisan teks hasil OCR yang tidak selalu akurat.
2. **Layout tabel 9 kolom** membuat teks hasil ekstraksi **terpotong dan tercampur antar kolom** — pencarian frasa (mis. "Penyediaan Gaji dan Tunjangan ASN") gagal walau barisnya ada. Ekstraksi per sel harus berbasis koordinat (pdfplumber `extract_words` + clustering kolom), bukan `pdftotext`.
3. **Baris terpotong antar halaman**: nama nomenklatur sering berlanjut ke halaman berikutnya; perlu penanganan "continuation row".
4. Beberapa kode/urusan bisa salah baca (mis. `X` sebagai placeholder urusan pada template).
5. Total Â± 2.684 halaman; ekstraksi otomatis butuh verifikasi sampel manual dan aturan validasi (panjang segmen, rentang kode, referensi silang program–kegiatan).

### 1.6 Implikasi untuk aplikasi verifikasi RKA

Data dari dokumen ini adalah **referensi aturan** untuk memeriksa RKA/DPPA:

- Validasi **keberadaan & keaktifan kode** sub-kegiatan (B/C) dan rekening (H/I/J/K).
- Deteksi **kode yang dinonaktifkan** (1.548 + 1.223 kode) → tolak/peringatkan, dengan mempertimbangkan masa transisi (perencanaan 2026; penganggaran 2026–2027).
- Validasi **nomenklatur** harus sama persis dengan master (bukan sekadar kode benar).
- Validasi **kinerja/indikator/satuan** per sub-kegiatan.
- Validasi **sumber pendanaan** (bagian H) terhadap kolom "Sumber Dana" pada DPPA.
- Perlu **master konsolidasi** (050-5889 + Perubahan I–IV) sebagai basis data, bukan hanya PDF ini.

---

## 2. Contoh DPPA — Kab. Tulang Bawang 2026

**Dokumen**: *Dokumen Pelaksanaan Pergeseran Anggaran (DPPA) — Rincian Belanja SKPD*, 3 halaman, APBD Perubahan TA 2026, Dinas Komunikasi dan Informatika.

### 2.1 Identitas anggaran

| Field | Nilai |
|-------|-------|
| Nomor DPPA | `DPPA/A.2/2.16.2.20.2.21.17.0000/001/2026` |
| Urusan | 2 — Urusan wajib non-pelayanan dasar |
| Bidang | 2.16 — Komunikasi dan Informatika |
| Program | 2.16.03 — Pengelolaan Aplikasi Informatika |
| Kegiatan | 2.16.03.2.02 — Pengelolaan E-Government |
| Sub kegiatan | 2.16.03.2.02.0025 — Koordinasi pemanfaatan Portal Pelayanan Pemerintah Daerah yang terintegrasi |
| Sumber dana | DAU |
| Alokasi tahun-1 / tahun / tahun+1 | Rp0 / **Rp27.300.000** / Rp40.000.000 |
| Waktu | Januari–Desember |
| Penandatangan | Kepala Dinas Kominfo (Nanang Wisnaga), PPKD (Haryanto), TAPD (4 nama) |

> **Temuan penting**: kode sub-kegiatan **2.16.03.2.02.0025 justru tercantum pada Lampiran II.C — daftar PENONAKTIFAN** (hal. 2655), bukan pada daftar pemutakhiran. Lihat §2.5.

### 2.2 Isi rincian belanja

Rekening: `5.1.02.02.001.00046` — **Belanja Jasa Konversi Aplikasi/Sistem Informasi** (total Rp27.300.000, PPN 0%)

| Uraian | Vol | Satuan | Harga | Jumlah |
|--------|-----|--------|-------|--------|
| Layanan AI ChatGPT Plus (spesifikasi: idem) | 1 Tahun | Tahun | Rp12.300.000 | Rp12.300.000 |
| Layanan WhatsApp Bussines (spesifikasi: idem) | 1 Tahun | Tahun | Rp15.000.000 | Rp15.000.000 |
| **Jumlah** | | | | **Rp27.300.000** |

Rencana realisasi bulanan: **Februari Rp27.300.000**, bulan lain Rp0. Nilai sebelum = setelah (tidak ada pergeseran nominal).

### 2.3 Ciri dokumen yang harus bisa diverifikasi

- Header hierarki lengkap: urusan → bidang → program → kegiatan → sub kegiatan → organisasi/unit.
- Tabel indikator **sebelum vs setelah** (capaian, masukan, keluaran, hasil) beserta tolak ukur dan target.
- Rincian belanja **sebelum vs setelah** per baris + kolom "Bertambah/Berkurang (Rp)".
- Setiap item punya **spesifikasi**; beberapa item punya sub-rincian `[ # ]` (sumber dana) dan `[ - ]` (uraian).
- Rekapitulasi jumlah per level (sub kegiatan → SKPD) dan rencana realisasi per bulan.
- Blok tanda tangan: Kepala Dinas, PPKD, TAPD.

### 2.4 Temuan / red flag pada contoh

1. **Objek belanja tidak lazim**: langganan "AI ChatGPT Plus" dan "WhatsApp Bussines" dianggarkan pada *Belanja Jasa Konversi Aplikasi/Sistem Informasi* — perlu diuji kesesuaian objek/uraian belanja.
2. **Salah ketik nomenklatur**: "WhatsApp **Bussines**" (seharusnya *Business*).
3. **PPN 0%** untuk jasa pihak ketiga — perlu konfirmasi dasar pembebasan.
4. **Spesifikasi = uraian** (tidak informatif) → sulit menilai kewajaran harga.
5. **Alokasi tahun-1 Rp0** padahal ada realisasi; **realisasi 100% di Februari** untuk belanja jasa 1 tahun — indikasi perencanaan kas tidak wajar.
6. Semua item berakhir `00046` (satu rekening) dengan total sama persis dengan alokasi, tanpa komponen pajak/administrasi.

Poin-poin ini bisa dijadikan **ruleset awal** untuk mesin verifikasi.

### 2.5 Uji kesesuaian DPPA terhadap Kepmendagri 900.1-861/2026

| Unsur DPPA | Status | Keterangan |
|---|---|---|
| Urusan 2 / Bidang 2.16 | ✅ | Nomenklatur "Komunikasi dan Informatika" sesuai. |
| Program 2.16.03 | ✅ | "Program Pengelolaan Aplikasi Informatika" sesuai (dimuat di Lampiran I.C). |
| Kegiatan 2.16.03.2.02 | ✅ | "Pengelolaan E-government di Lingkup Pemerintah Daerah Kabupaten/Kota" sesuai. |
| **Sub kegiatan 2.16.03.2.02.0025** | ❌ **Tidak sesuai** | Kode ini masuk **daftar penonaktifan** (Lampiran II.C, hal. 2655) dengan nomenklatur yang sama. |
| Indikator keluaran ("Jumlah Layanan Pemda yang memanfaatkan Portal …") | ⚠️ | Teks indikator sama persis dengan sub-kegiatan pengganti **0042**, bukan dengan 0025. |
| Rekening 5.1.02.02.001.00046 | ➖ | Tidak dimuat (tidak berubah) → tidak dapat diverifikasi dari dokumen ini. |
| Sumber dana DAU | ➖ | Bagian H hanya memuat akun yang berubah ("Sisa DAU"), bukan DAU reguler. |

**Pengganti yang tersedia pada Lampiran I.C**:
`2.16.03.2.02.0042` — *Koordinasi pengelolaan aplikasi, data/informasi, dan layanan pemerintah daerah berbasis elektronik yang terintegrasi*
· Kinerja: "Terlaksananya pengelolaan aplikasi, data/informasi, dan layanan pemerintah daerah berbasis elektronik yang terintegrasi"
· Indikator: "Jumlah Layanan Pemda yang memanfaatkan Portal pelayanan Pemerintah Daerah terintegrasi, yaitu Portal Pelayanan Publik, Portal Administrasi Pemerintahan, dan/atau Portal Data Nasional"
· Satuan: Layanan

**Aspek waktu**: DPPA ditandatangani **16 Maret 2026**, Kepmendagri ditetapkan **7 Mei 2026** dan berlaku pada tanggal ditetapkan. Jadi kode 0025 kemungkinan masih sah saat DPPA dibuat, tetapi **tidak lagi sah** untuk penyusunan dokumen perencanaan 2026 dan penganggaran 2026–2027 setelah 7 Mei 2026 (Diktum KEEMPAT huruf a dan b) — termasuk APBD Perubahan 2026.

**Kesimpulan**: secara struktur dan sebagian besar nomenklatur DPPA sudah mengikuti Kepmendagri, tetapi **kode sub-kegiatan 0025 sudah dinonaktifkan** dan indikatornya mengikuti kode pengganti 0042. DPPA ini perlu disesuaikan bila dipakai untuk tahapan setelah 7 Mei 2026.

---

## 3. Langkah berikutnya yang disarankan

1. **Kumpulkan master lengkap**: Kepmendagri 050-5889/2021 + Perubahan I–IV (dan/atau ekspor resmi dari SIPD) — dokumen ini saja tidak cukup sebagai basis data.
2. **Ekstraksi tabel terstruktur** dari PDF ini (koordinat, bukan teks linier) → CSV/SQL: `master_subkegiatan`, `master_rekening`, `master_sumber_dana`, `penonaktifan`.
3. **Uji validitas ekstraksi**: sampel acak 100 baris vs PDF asli; cek integritas relasi program→kegiatan→sub-kegiatan.
4. **Definisikan ruleset verifikasi** berdasarkan Diktum KEDUA + temuan DPPA di atas.
5. Susun `PRD.md` (masih kosong) dengan data model, alur unggah DPPA, dan daftar aturan verifikasi.
