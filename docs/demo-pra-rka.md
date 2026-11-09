# Bahan Demo PRA-RKA untuk Kepala Bidang Anggaran BPKAD

Durasi sekitar 25 menit. Contoh yang dipakai adalah PRA-RKA **Dinas Komunikasi dan
Informatika TA 2027, sub kegiatan 2.16.03.2.02.0040 Penyediaan Akses Internet**. Contoh ini
dibuat dalam dua keadaan: **bermasalah** (4 Error, 14 Warning) dan **benar** (bersih, skor 100).

## Pesan utama

1. **Kesalahan ditangkap sebelum masuk SIPD.** Saat ini kesalahan baru ditemukan setelah
   RKA tercetak dari SIPD. Dengan PRA-RKA, SKPD tidak bisa mengajukan selama pra-cek masih
   menemukan Error.
2. **Isian Kepmendagri tidak bisa dikarang.** Sub kegiatan, indikator keluaran beserta
   satuannya, rekening, dan sumber dana dipilih dari master Kepmendagri 050-5889/2021 beserta
   Perubahan I–IV.
3. **Persetujuan berjenjang dan tercatat.** Alurnya SKPD → BAPPERIDA → BPKAD. Setiap
   persetujuan ditandatangani, terikat pada versi isian, dan riwayatnya tersimpan.
4. **Bukti bahwa yang diinput ke SIPD sama dengan yang disetujui.** Cetakan SIPD diunggah
   lalu dicocokkan otomatis dengan PRA-RKA yang disetujui.

## Persiapan (H-1 dan 15 menit sebelum demo)

1. Sambungkan VPN kantor (database ada di server 172.16.4.36).
2. Jalankan worker dan web:
   ```sh
   .venv/bin/python -u worker/worker.py          # terminal 1
   cd web && npx next dev -p 3000                # terminal 2
   ```
3. Siapkan data demo dalam keadaan **bermasalah**:
   ```sh
   .venv/bin/python tools/demo_pra_rka.py
   ```
   Skrip mencetak tautan PRA-RKA demo dan daftar temuan pra-cek. Simpan tautannya.
4. Buka tiga jendela browser (atau satu jendela biasa dan dua jendela penyamaran), masing-masing
   login lewat halaman login pengembangan:
   - **Operator SKPD**: Dinas Komunikasi dan Informatika
   - **Verifikator BAPPERIDA**
   - **Verifikator BPKAD**
5. Uji cepat: buka tautan PRA-RKA demo di jendela operator dan pastikan panel pra-cek
   menampilkan **4 Error**.

Bila waktu demo terbatas, perbaikan bisa langsung diterapkan dengan
`.venv/bin/python tools/demo_pra_rka.py --keadaan benar` (lihat langkah 4).

## Alur demo

### 1. Pembuka (2 menit)

Tunjukkan **Beranda** operator: kartu status dan daftar "perlu tindakan".

> "Selama ini kesalahan RKA baru ketahuan setelah dicetak dari SIPD, lalu bolak-balik
> revisi. Aplikasi ini memindahkan pemeriksaan ke tahap sebelum input SIPD."

### 2. Isian dari Kepmendagri (3 menit)

Buka **Susun PRA-RKA**. Ketik "internet" di pilihan sub kegiatan, tapi jangan dibuat
(contohnya sudah ada).

- Daftar hanya berisi sub kegiatan bidang urusan SKPD tersebut (2.16 untuk Kominfo). Kode
  lintas urusan `X.XX` otomatis disesuaikan dengan bidang SKPD.
- Pratinjau menampilkan kinerja, indikator keluaran, dan **satuan dari master yang terkunci**.
  Untuk sub kegiatan ini satuannya "Titik", dan SKPD tidak bisa menggantinya.

### 3. Pra-cek PRA-RKA bermasalah (5 menit)

Buka PRA-RKA demo di jendela operator.

- Panel **Pra-cek otomatis** menampilkan 4 Error dan 14 Warning.
- Tombol **Ajukan** tidak aktif: "Ajukan aktif setelah isian disimpan dan pra-cek bersih dari Error".
- Bahas beberapa temuan yang paling relevan bagi bidang anggaran (nomor sesuai tabel di bawah):
  - **[3]** Satuan kabel UTP berisi `1850000`. Harga terketik di kolom satuan; kesalahan ini
    pernah benar-benar terjadi saat uji coba.
  - **[12]** Router Rp12,75 juta dianggarkan di rekening *aset yang tidak memenuhi kriteria
    kapitalisasi*; sistem menyarankan Belanja Modal.
  - **[11]** PPN 0% pada layanan internet dari penyedia (jasa pihak ketiga), padahal SSH
    belum termasuk PPN.
  - **[13]** Baris router terinput dua kali.
  - **[16]** "Langganan ChatGPT Plus" pada rekening lisensi ditandai tidak lazim.
- Jelaskan bedanya: **Error wajib diperbaiki** (memblokir pengajuan), sedangkan **Warning**
  menjadi bahan pertimbangan pemeriksa.

Bila ditanya "dari mana aturannya", buka menu **Cara Kerja**. Halaman itu berisi daftar rule
VR-01..VR-21 dan KLP, dasar aturannya, cara skor dihitung, dan glosarium istilah.

### 4. Perbaikan oleh SKPD (4 menit)

Perbaiki dua atau tiga butir langsung di layar supaya terlihat mudah:

1. **Sumber Pendanaan** → pilih "Dana Alokasi Umum (DAU)" [1].
2. **Target keluaran** → isi `45` (satuan Titik terkunci dari master) [2].
3. Rincian kabel UTP → ganti satuan menjadi `Roll` [3].

Lalu klik **Simpan** dan **Pra-cek**; jumlah Error berkurang.

Sisa perbaikan diterapkan dengan skrip (sampaikan bahwa ini sama dengan mengisi form),
kemudian muat ulang halaman:

```sh
.venv/bin/python tools/demo_pra_rka.py --keadaan benar
```

Hasilnya: **0 Error, 0 Warning, skor 100**, dan total berubah dari Rp795.300.000 menjadi
Rp840.550.000. Rincian perubahan total ada di bagian "Angka".

### 5. Ajukan dengan tanda tangan Kepala SKPD (2 menit)

- Di panel Ringkasan muncul kotak **Tanda tangan Kepala SKPD** atas nama penandatangan yang
  dipilih (Kepala Dinas Kominfo).
- Bubuhkan tanda tangan dengan mouse atau layar sentuh. Tombol **Ajukan** baru aktif setelah
  itu. Klik **Ajukan**.
- Status berubah menjadi **Diperiksa BAPPERIDA**, dan stepper alur persetujuan bergeser.

### 6. Pemeriksaan BAPPERIDA (3 menit)

Pindah ke jendela **BAPPERIDA** dan buka PRA-RKA dari Beranda ("perlu tindakan").

- Tunjukkan tombol **Catatan** per bagian dan per baris rincian. Misalnya beri catatan pada
  baris internet: "Pastikan 45 titik sesuai Renja".
- Ada dua pilihan:
  - **Kembalikan** (wajib bercatatan): SKPD melihat catatan di baris yang dikomentari dan
    mengajukan ulang. Pengajuan ulang kembali ke BAPPERIDA, versinya naik, dan versi lama
    tersimpan.
  - **Setujui**: bubuhkan tanda tangan dulu, lalu klik Setujui. Tombol Setujui tidak aktif
    sebelum ada tanda tangan.
- Untuk menghemat waktu, pilih **Setujui**.

### 7. Pemeriksaan BPKAD (2 menit)

Pindah ke jendela **BPKAD**, lalu bubuhkan tanda tangan dan klik **Setujui**.

- Status menjadi **Disetujui** dan isian terkunci.
- Di kartu **Riwayat**, tunjukkan setiap aksi beserta gambar tanda tangan, nama/NIP, dan kode
  `#…`. Kode itu adalah sidik digital (SHA-256) isian versi yang ditandatangani: bila isian
  berubah, sidiknya ikut berubah.

### 8. Cetak RKA dan Excel (2 menit)

Klik **Cetak RKA**.

- Tata letaknya mengikuti **Cetak RKA Rincian Belanja SIPD**, sehingga SKPD tinggal
  menyalin ke SIPD baris demi baris.
- Bagian yang ditunjukkan: rekening berjenjang, `[ # ]` kelompok dengan Sumber Dana,
  koefisien internet "540 Titik / Bulan" (45 titik × 12 bulan, gaya SIPD), tanda tangan Kepala SKPD, dan tabel **Pemeriksa PRA-RKA**
  (BAPPERIDA, BPKAD) beserta tanda tangannya.
- Tanda air "PRA-RKA" menandai bahwa ini bukan cetakan SIPD.
- Klik **Cetak / simpan PDF** dan simpan berkasnya, karena akan dipakai di langkah 9. Tunjukkan
  juga tombol **Excel**.

### 9. Pencocokan dengan SIPD (2 menit)

Kembali ke jendela **operator**, lalu cari kartu **Pencocokan dengan SIPD** di bawah halaman.

- Sampaikan terus terang: *"Untuk demo, cetakan SIPD diwakili PDF yang baru kita simpan,
  karena tata letaknya sama. Dalam praktik, SKPD mengunggah PDF dari menu Cetak RKA di SIPD."*
- Unggah PDF tersebut. Dalam beberapa detik statusnya menjadi **Sesuai SIPD**, dengan
  keterangan "Item cocok 5 dari 5".
- Jelaskan: bila nilai di SIPD berbeda (harga, volume, item hilang/tambahan, total),
  statusnya **Berbeda dengan SIPD** dengan tabel selisih PRA-RKA vs SIPD. BPKAD menerima
  notifikasi untuk kasus ini.

### 10. Notifikasi (1 menit, cukup dijelaskan)

Setiap pengajuan, pengembalian, persetujuan, dan hasil pencocokan mengirim notifikasi push
lewat aplikasi SIAPTUBA ke pemeriksa atau operator yang bersangkutan. Akun login
pengembangan tidak menerima push; notifikasi nyata berjalan setelah pengguna login dengan
SSO SIAPTUBA dan endpoint notifikasi SIAPTUBA dideploy.

## Tabel kesalahan dan perbaikan

| No  | Bagian                                  | Isian bermasalah                                                         | Temuan sistem                                                                | Perbaikan                                                                       |
| --- | --------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 1   | Sumber Pendanaan                        | belum dipilih                                                            | **Error** KLP: sumber pendanaan belum dipilih                                | Dana Alokasi Umum (DAU)                                                         |
| 2   | Indikator Keluaran                      | target kosong                                                            | **Error** KLP; Warning VR-09 (indikator tidak lengkap), VR-10 (satuan)       | 45 Titik                                                                        |
| 3   | Rincian: Kabel UTP Cat6                 | koefisien `6 × 1850000`                                                  | **Error** KLP: satuan berupa angka, kemungkinan harga terketik di satuan     | `6 Roll`                                                                        |
| 4   | Rincian: Konektor RJ45 Cat6             | harga Rp0                                                                | **Error** KLP: item dengan harga Rp0                                         | Rp175.000 per box                                                               |
| 7   | Lokasi                                  | kosong                                                                   | Warning KLP                                                                  | Kab. Tulang Bawang, Semua Kecamatan                                             |
| 8   | Target Capaian Program                  | `100 pesen`                                                              | Warning KLP: salah ketik "pesen" → "persen"                                  | 100 Persen                                                                      |
| 9   | Target Hasil                            | `90`                                                                     | Warning KLP: target tanpa satuan                                             | 90 Persen                                                                       |
| 10  | Penandatangan                           | belum dipilih                                                            | Warning KLP                                                                  | Kepala Dinas Kominfo                                                            |
| 11  | Rincian: internet dedicated & ChatGPT   | PPN 0% pada rekening jasa (5.1.02.02)                                    | Warning VR-17: PPN 0% pada jasa pihak ketiga                                 | Internet PPN 11%                                                                |
| 12  | Rincian: Router Rp12.750.000            | rekening 5.1.02.01.004.00410 (aset tidak memenuhi kriteria kapitalisasi) | Warning KLP: harga di atas batas kapitalisasi, pertimbangkan Belanja Modal   | 5.2.02.10.002.00004 Belanja Modal Peralatan Jaringan                            |
| 13  | Rincian: Router                         | baris terinput dua kali                                                  | Warning VR-15: item duplikat                                                 | satu baris                                                                      |
| 14  | Rincian: jasa pemeliharaan jaringan     | "pemeliharan"                                                            | Warning VR-06: salah ketik → "pemeliharaan"                                  | "Jasa pemeliharaan jaringan LAN perangkat daerah"                               |
| 15  | Rincian: jasa pemeliharaan jaringan     | spesifikasi kosong                                                       | Warning VR-16: spesifikasi tidak diisi                                       | "Pemeliharaan rutin dan penanganan gangguan 45 titik, respons maksimal 1x24 jam" |
| 16  | Rincian: Langganan ChatGPT Plus         | langganan AI konsumen di rekening lisensi                                | Warning VR-18: uraian tidak lazim untuk objek belanja                        | dihapus                                                                         |

Nomor 5–6 sengaja tidak dipakai. Dari 4 Error dan 14 Warning, VR-09 dan VR-10 adalah turunan
nomor 2, sedangkan KLP kapitalisasi dan VR-17 masing-masing muncul dua kali (router dua baris;
internet dan ChatGPT).

## Angka

| Item                           | Bermasalah      | Benar           | Sebab                     |
| ------------------------------ | --------------- | --------------- | ------------------------- |
| Internet dedicated 45 titik × 12 bulan | Rp675.000.000   | Rp749.250.000   | PPN 11% dianggarkan       |
| Router 2 unit                  | Rp51.000.000    | Rp25.500.000    | duplikat dihapus, pindah ke Belanja Modal |
| Kabel UTP 6 roll               | Rp11.100.000    | Rp11.100.000    | satuan diperbaiki         |
| Konektor RJ45 4 box            | Rp0             | Rp700.000       | harga diisi               |
| Jasa pemeliharaan jaringan     | Rp54.000.000    | Rp54.000.000    | teks diperbaiki           |
| Langganan ChatGPT Plus         | Rp4.200.000     | —               | dihapus                   |
| **Total**                      | **Rp795.300.000** | **Rp840.550.000** |                         |

Pesan yang bisa disampaikan: pra-cek tidak hanya merapikan teks. Tanpa koreksi ini, kebutuhan
PPN internet sebesar Rp74,25 juta tidak teranggarkan, dan router tercatat ganda Rp25,5 juta.

## Pertanyaan yang mungkin muncul

**Apakah aplikasi ini menggantikan SIPD?**
Tidak. SIPD tetap sistem resmi. PRA-RKA adalah tahap penyusunan dan persetujuan sebelum input
SIPD, dan pencocokan membuktikan isian SIPD sama dengan yang disetujui.

**Seberapa akurat data master Kepmendagri-nya?**
Master disusun dari Kepmendagri 050-5889/2021 beserta Perubahan I–IV dan masih berstatus
*provisional*, menunggu validasi BPKAD lewat paket uji. Ada 13 kode sub kegiatan yang tercatat
aktif sekaligus nonaktif di sumber; pra-cek menandainya sebagai Warning.

**Dari mana batas kapitalisasi Rp1.000.000?**
Itu **asumsi** sementara untuk peralatan dan mesin. Angka ini perlu disesuaikan dengan
kebijakan akuntansi Pemkab Tulang Bawang (`data/rules/kamus.json` → `batas_kapitalisasi`).

**Apakah harga satuan sudah dicek terhadap SSH?**
Belum. Harga masih diinput manual. Pemilihan item dari SSH/SBU/HSPK/ASB (tahap P6) menunggu
data SSH TA 2027 dari BPKAD. Item di luar SSH nantinya boleh diusulkan SKPD dan diputuskan BPKAD.

**Apakah pagu sudah dibatasi?**
Belum. Pagu indikatif (BAPPERIDA) dan plafon KUA-PPAS (TAPD) dijadwalkan di tahap P3. Kapan
melebihi pagu diblokir dan kapan cukup diberi peringatan masih perlu diputuskan.

**Apakah tanda tangannya sah?**
Tanda tangan ini adalah tanda tangan elektronik tidak tersertifikasi (goresan) yang terikat
pada sidik digital versi isian. Fungsinya sebagai bukti persetujuan internal. Tanda tangan
elektronik tersertifikasi (TTE BSrE) dapat menggantikannya kemudian.

**Apa yang belum bisa dicek otomatis?**
Kewajaran isian bebas seperti kelompok sasaran yang diisi asal-asalan, kesesuaian volume
dengan kebutuhan riil, dan kewajaran harga sebelum SSH tersedia. Untuk hal-hal ini
pemeriksa memakai catatan per baris.

**Nama pegawai dan kode SKPD di layar asli?**
Belum. Data pegawai dan kode SKPD saat ini **dummy berformat asli**, karena tabel `profiles`
dan `kode_skpd` di SIAPTUBA belum terisi. Setelah terisi, sinkronisasi memakai data asli.

## Setelah demo

- Kembalikan data demo ke keadaan bermasalah untuk demo berikutnya:
  `.venv/bin/python tools/demo_pra_rka.py`. Skrip menghapus lalu membuat ulang **hanya**
  PRA-RKA Kominfo sub kegiatan 2.16.03.2.02.0040 TA 2027.
- Catat pertanyaan dan masukan Kepala Bidang Anggaran, terutama soal batas kapitalisasi,
  aturan pagu, kebutuhan TTE, dan SKPD percontohan untuk uji coba P5.
