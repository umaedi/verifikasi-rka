# Rencana: Penyusunan & Persetujuan PRA-RKA

| | |
|---|---|
| Status | P0–P2 diimplementasikan (5 Nov 2026): peran, sinkron SIAPTUBA, form PRA-RKA, pra-cek, alur persetujuan. P4 + tanda tangan + notifikasi selesai (9 Nov 2026, PRD v0.5 FR-15/16/19/20). P3 ditunda, P5 berikutnya |
| Tanggal | 5 November 2026 |
| Branch | `feature/pra-rka` |
| Dasar | Diskusi dengan BPKAD (alur baru), contoh `rka/… 2.16.01.2.02.0001 Penyediaan Gaji dan Tunjangan ASN-2.pdf` |

## 1. Alur baru

```
SKPD menyusun PRA-RKA ──► diajukan ke BAPPERIDA ──setuju──► diteruskan ke BPKAD ──setuju──► SKPD input ke SIPD
        ▲                         │ revisi                          │ revisi
        └─────────────────────────┴─────────────────────────────────┘
```

Perubahan mendasar dibanding aplikasi saat ini:

| | Saat ini (Fase A) | Alur baru |
|---|---|---|
| Kapan diperiksa | **Setelah** RKA/DPA dicetak dari SIPD | **Sebelum** RKA masuk SIPD |
| Bentuk masukan | PDF cetakan SIPD, diekstrak | **Isian terstruktur** di aplikasi |
| Cara mencegah kesalahan | Mendeteksi kesalahan lalu melaporkannya | **Mencegah sejak awal**: isian dipilih dari master, tidak diketik bebas |
| Pengguna | BPKAD (admin, verifikator) | SKPD (penyusun), BAPPERIDA dan BPKAD (pemeriksa), admin |
| Hasil | Temuan + skor | PRA-RKA yang disetujui berjenjang, siap diinput ke SIPD |

Mesin verifikasi yang sudah ada **tetap dipakai** untuk dua hal:

1. **Pra-cek otomatis** saat SKPD menyusun dan sebelum mengajukan. Rule VR-01..VR-21 dijalankan langsung atas data terstruktur, tanpa ekstraksi PDF.
2. **Pencocokan dengan SIPD.** Setelah SKPD menginput ke SIPD, cetakan RKA SIPD diunggah dan diekstrak, lalu dibandingkan baris per baris dengan PRA-RKA yang disetujui. Dengan begitu yang masuk SIPD terbukti sama dengan yang disetujui.

## 2. Pemetaan isian RKA ke sumber data

Pemetaan dibuat dari contoh RKA Penyediaan Gaji dan Tunjangan ASN (3 halaman: header, indikator, rincian belanja 20 rekening).

**Keterangan:** 🔒 = dipilih dari master (tidak bisa diketik bebas) · ✍️ = diisi SKPD dengan batasan · ⚙️ = dihitung otomatis

| Isian RKA | Cara isi | Sumber | Data kita |
|---|---|---|---|
| Urusan, Bidang Urusan, Program, Kegiatan | 🔒 otomatis dari sub kegiatan | Kepmendagri Lampiran I.C (hierarki) | ✅ ada: 960 aktif |
| Sub Kegiatan | 🔒 pilih, hanya yang **aktif** pada tahun anggaran | Kepmendagri Lampiran I.C | ✅ ada: 3.554 aktif, termasuk 115 kode lintas urusan `X.XX` |
| Unit / Sub Unit Organisasi | 🔒 otomatis dari akun SKPD | Kode SKPD versi SIPD (mis. `2.16.2.20.2.21.17.0000`) | ⚠️ SIAPTUBA punya `bpkad_skpds` (kode & nama SKPD) dan `opds` (SSO); perlu dipetakan |
| Sumber Pendanaan | 🔒 pilih | Kepmendagri Lampiran I.H | ✅ ada: 840 aktif |
| Lokasi | 🔒 pilih kecamatan/kelurahan/desa | Kode wilayah Kemendagri (Kab. Tulang Bawang) | ❌ belum ada |
| Waktu Pelaksanaan | ✍️ pilih bulan mulai–selesai | — | — |
| SPM, Jenis Layanan | 🔒 pilih (opsional; di contoh berisi "-") | Permendagri 59/2021 (SPM) | ❌ belum ada |
| Kelompok Sasaran | ✍️ teks singkat | — | — |
| Alokasi tahun-1 | ⚙️ dari anggaran tahun sebelumnya | Data APBD/realisasi BPKAD | ❌ belum ada |
| Alokasi tahun | ⚙️ = total rincian belanja | — | — |
| Alokasi tahun+1 | ✍️ prakiraan maju | — | — |
| **Indikator keluaran sub kegiatan** | 🔒 tolok ukur & **satuan terkunci**, SKPD hanya mengisi **angka target** | Kepmendagri I.C (mis. "Jumlah Orang yang Menerima Gaji dan Tunjangan ASN" / Orang/bulan) | ✅ ada untuk semua sub kegiatan |
| Indikator capaian program, hasil kegiatan | 🔒 dari dokumen perencanaan | **Bukan Kepmendagri.** Lampiran C hanya mendefinisikan indikator di tingkat sub kegiatan; capaian program & hasil berasal dari Renstra/Renja (BAPPERIDA) | ❌ belum ada |
| Indikator masukan | ⚙️ = total belanja | — | — |
| Kode rekening | 🔒 pilih, akun 5 yang aktif | Kepmendagri Lampiran I.J | ✅ ada |
| **Item belanja** (uraian, spesifikasi, satuan, harga) | 🔒 pilih dari standar harga, **bukan diketik** | **SSH / SBU / HSPK / ASB** Perbup Tulang Bawang. Standar harga ini juga memetakan item ke kode rekening yang boleh dipakai | ❌ **belum ada, data paling penting** |
| Koefisien | ✍️ angka; satuan dari SSH, bisa majemuk (Orang × Bulan) | — | — |
| PPN | ⚙️ dihitung dari tarif bila item objek PPN (SSH belum termasuk PPN) | Kamus `ppn_bukan_objek` (sudah ada) + penanda PKP | ⚠️ sebagian ada |
| Jumlah per item, rekap rekening, total | ⚙️ otomatis | — | — |
| Kelompok `[#]` / sub-kelompok `[-]` | ✍️ judul paket | — | — |
| Tim Anggaran, tanda tangan | ⚙️ dari data pengguna & persetujuan | — | — |

**Kesimpulan:** target "SKPD tidak bisa mengarang rincian belanja" bergantung pada **master standar harga (SSH/SBU/HSPK/ASB)**. Kode, nomenklatur, dan indikator sub kegiatan sudah tersedia dari Kepmendagri. Item dan harga belanja tidak diatur Kepmendagri, melainkan oleh standar harga pemda.

Kasus khusus: **belanja gaji dan tunjangan** (seperti contoh ini) nilainya berasal dari data kepegawaian, bukan SSH. Polanya 1 item per rekening dengan koefisien "1 Tahun". Usulan: nilai diisi langsung per rekening, dengan rekening terbatas pada `5.1.01` (belanja pegawai).

## 3. Peran dan status

| Peran | Wewenang |
|---|---|
| Operator SKPD | Menyusun, mengedit (saat Draft/Revisi), dan mengajukan PRA-RKA **OPD sendiri**, berdasarkan `opd_id` dari SSO SIAPTUBA |
| Verifikator BAPPERIDA | Memeriksa kesesuaian dengan perencanaan (Renja, indikator, pagu indikatif): setuju atau kembalikan dengan catatan |
| Verifikator BPKAD | Memeriksa penganggaran (rekening, standar harga, PPN, total): setuju atau kembalikan dengan catatan |
| Admin | Master data, pengguna & peran, standar harga, pagu |

```
DRAFT ─ajukan─► DIAJUKAN_BAPPERIDA ─setuju─► DIAJUKAN_BPKAD ─setuju─► DISETUJUI ─► (SKPD input ke SIPD) ─► SESUAI_SIPD
   ▲                    │ kembalikan                │ kembalikan
   └──── REVISI ◄───────┴───────────────────────────┘
```

- Setiap pengajuan menyimpan **versi** (snapshot isian), sehingga pemeriksa bisa melihat apa yang berubah sejak revisi sebelumnya.
- Catatan pemeriksa bisa diberikan **per baris** (indikator, rekening, item) atau untuk keseluruhan.
- Pra-cek otomatis wajib bersih dari Error sebelum tombol Ajukan aktif.
- Jejak audit: siapa mengajukan, menyetujui, atau mengembalikan, kapan, dan dengan catatan apa.

## 4. Yang dipakai ulang dari aplikasi saat ini

| Komponen | Dipakai untuk |
|---|---|
| Master Kepmendagri di PostgreSQL (`master_*`) | Pilihan sub kegiatan, hierarki, sumber dana, rekening, indikator |
| Rule engine `verify_dppa.validate` | Pra-cek PRA-RKA. Rule sudah bekerja atas data terstruktur (dict hasil ekstraksi), jadi PRA-RKA cukup dibentuk ke struktur yang sama |
| Ekstraktor sel tabel `ekstraksi_sipd` | Membaca cetakan RKA SIPD untuk pencocokan "SIPD = PRA-RKA disetujui" |
| SSO SIAPTUBA, peran, audit log, UI (layout, kartu, stepper) | Login semua pihak; stepper dipakai untuk menampilkan status persetujuan |

## 5. Data yang perlu disediakan (penentu jadwal)

| # | Data | Pemilik | Wajib untuk |
|---|---|---|---|
| 1 | **Standar harga (SSH, SBU, HSPK, ASB) TA sasaran**, idealnya ekspor Excel dari SIPD, berisi kode, uraian, spesifikasi, satuan, harga, dan kode rekening | BPKAD | Rincian belanja terkunci |
| 2 | Daftar SKPD + kode SKPD SIPD + pemetaan ke OPD SIAPTUBA | BPKAD | Akses per SKPD |
| 3 | Indikator program & kegiatan (Renstra/Renja) per SKPD | BAPPERIDA | Capaian program, hasil |
| 4 | **Pagu indikatif** per SKPD/sub kegiatan (KUA-PPAS) | BAPPERIDA/TAPD | Kontrol total tidak melebihi pagu |
| 5 | Kode wilayah Kab. Tulang Bawang (kecamatan, kelurahan/desa) | Publik (Kemendagri) | Lokasi |
| 6 | Daftar akun pemeriksa BAPPERIDA & BPKAD, operator per SKPD | Admin | Peran |

## 6. Rencana aksi bertahap

| Tahap | Isi | Bergantung pada data |
|---|---|---|
| **P0 Fondasi** | Skema DB PRA-RKA (dokumen, versi, indikator, rekening, item, catatan, riwayat status); peran operator SKPD/BAPPERIDA/BPKAD; akses per OPD dari `opd_id` SSO; revisi PRD | #2, #6 |
| **P1 Penyusunan (SKPD)** | Form PRA-RKA: pilih sub kegiatan aktif (hierarki otomatis), sumber dana, lokasi, waktu; indikator keluaran terkunci dari master (isi angka target); rincian belanja: pilih rekening, pilih item dari SSH, isi koefisien, PPN & jumlah otomatis; mode khusus belanja pegawai; pra-cek langsung saat mengisi | #1, #5 (sementara bisa dengan SSH contoh) |
| **P2 Alur persetujuan** | Ajukan → BAPPERIDA → BPKAD, kembalikan dengan catatan per baris, versi & perbandingan antar versi, notifikasi (bisa lewat FCM/notifikasi SIAPTUBA), dasbor antrean per pemeriksa | — |
| **P3 Kontrol perencanaan** | Indikator program/kegiatan dari Renja; pagu indikatif & peringatan melebihi pagu | #3, #4 |
| **P4 Keluaran & SIPD** | Cetak PRA-RKA (format mirip RKA SIPD) + ekspor Excel untuk diinput ke SIPD; unggah cetakan SIPD lalu dicocokkan otomatis dengan PRA-RKA disetujui (memakai ekstraktor yang ada) → status SESUAI_SIPD atau daftar selisih | ✅ 2026-11-09 |
| **P5 Uji coba** | 2–3 SKPD percontohan (mis. Kominfo, yang korpusnya sudah kita punya), satu siklus penuh bersama BAPPERIDA & BPKAD | semua |

Urutan yang disarankan: **P0 → P1 → P2** sudah cukup untuk demo alur lengkap. P1 bisa dimulai dengan **SSH contoh** sambil menunggu SSH resmi, karena struktur datanya bisa disiapkan lebih dulu.

## 7. Keputusan yang perlu diambil

1. **Tahun anggaran sasaran**: PRA-RKA untuk RKA murni TA 2027? Apakah RKA perubahan (kolom sebelum/sesudah) juga perlu didukung, sekarang atau nanti?
2. **Satuan dokumen**: satu PRA-RKA = satu sub kegiatan (seperti cetakan SIPD), atau satu PRA-RKA per SKPD berisi banyak sub kegiatan yang diajukan sekaligus?
3. **Item di luar SSH**: apakah SKPD boleh mengusulkan item baru (diperiksa BPKAD lalu masuk SSH), atau mutlak hanya dari SSH?
4. **Peran BAPPERIDA vs BPKAD**: apa saja yang diperiksa masing-masing? Usulan: BAPPERIDA memeriksa program, sub kegiatan, indikator, dan pagu; BPKAD memeriksa rekening, item, harga, PPN, dan total.
5. **Belanja pegawai**: nilainya diisi manual oleh SKPD, atau diambil dari data kepegawaian (BKPSDM di SIAPTUBA)?
6. **Nasib fitur verifikasi PDF yang ada**: tetap dipertahankan untuk dokumen yang sudah ada di SIPD (DPA berjalan), dan dipakai ulang untuk pencocokan SIPD (P4)?

## 7a. Keputusan (5 November 2026)

| # | Keputusan |
|---|---|
| K1 | Tahun anggaran **2027**, RKA murni. RKA perubahan (sebelum/sesudah) menyusul |
| K2 | Satu PRA-RKA = **satu sub kegiatan**, seperti cetakan SIPD |
| K3 | **Dropdown hanya untuk data yang ada di Kepmendagri**: sub kegiatan (hierarki otomatis), sumber pendanaan, kode rekening, indikator keluaran sub kegiatan & satuannya. Isian lain, termasuk item belanja, harga, lokasi, capaian program, dan hasil, **diinput manual** sampai data resminya (SSH, Renja, wilayah) tersedia |
| K4 | Pembagian pemeriksaan: BAPPERIDA = program, sub kegiatan, indikator, pagu; BPKAD = rekening, item, harga, PPN, total |
| K5 | Belanja pegawai diisi per rekening `5.1.01` oleh SKPD |
| K6 | Fitur verifikasi PDF SIPD yang ada dipertahankan dan dipakai ulang untuk pencocokan SIPD (P4) |
| K7 | Nama SKPD dari tabel SIAPTUBA **`bpkad_skpds`**; data pegawai dari tabel **`profiles`** (bukan `users`). Keduanya hanya dibaca dan disalin ke database aplikasi lewat skrip sinkronisasi |
| K8 | Selama pengembangan boleh memakai **data dummy berformat seperti data asli**, mis. kode SKPD format SIPD, NIP 18 digit, nama bergelar, pangkat/golongan. Data dummy ditandai dan hanya dibuat atas perintah eksplisit (`--dummy`). Kondisi lokal: `kode_skpd` di `bpkad_skpds` masih kosong dan `profiles` belum berisi data |

## 8. Dampak ke PRD

PRD v0.3 perlu direvisi karena tujuan produk bergeser dari "memverifikasi dokumen SIPD" menjadi "menyusun dan menyetujui PRA-RKA sebelum SIPD, lalu memastikan SIPD sesuai". Yang terdampak antara lain §2 (tujuan), §3 dan D6 (peran: tambah operator SKPD, verifikator BAPPERIDA dan BPKAD), §4 (lingkup), §5 (alur), §6 (kebutuhan fungsional baru), §8 (data model), dan §12 (rencana rilis). Revisi dilakukan setelah keputusan di §7 diambil.
