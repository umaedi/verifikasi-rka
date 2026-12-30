# Arsitektur MADUARO TUBA (verifikasi-rka)

Dokumen ini menggambarkan implementasi repositori per 9 Desember 2026, sama dengan build produksi 11 November 2026. [PRD](PRD.md) memuat tujuan produk, kebutuhan, dan keputusan. [README](README.md) memuat langkah penyiapan dan operasi.

Aplikasi punya dua modul yang berbagi akun, master, dan worker:

- **Modul A — PRA-RKA**: SKPD menyusun usulan per subkegiatan, yang disetujui berjenjang sampai BPKAD sebelum diinput ke SIPD, lalu dicocokkan dengan cetakan SIPD.
- **Modul B — verifikasi PDF SIPD**: verifikator BPKAD mengunggah PDF DPA/RKA dari SIPD dan meninjau temuan terhadap master Kepmendagri.

## 1. Gambaran sistem

```mermaid
flowchart LR
    U["Operator, kepala bidang/SKPD,<br/>verifikator, admin"] --> W["Next.js<br/>UI dan API"]
    W <-->|"Prisma dan adapter pg"| P[("PostgreSQL")]
    W <-->|"Simpan dan sajikan PDF"| F[("UPLOAD_DIR")]
    W -->|"Cari pegawai per NIP (SELECT)"| M[("MySQL SIAPTUBA")]
    P <-->|"Antrean dokumen, pra-cek,<br/>pencocokan, outbox"| Y["Worker Python"]
    F -->|"Baca PDF"| Y
    Y -->|"Notifikasi HMAC"| S["SIAPTUBA<br/>portal dan notifikasi"]
    D["PDF Kepmendagri dan manifest"] --> E["Ekstraksi dan konsolidasi Python"]
    E --> L[("SQLite master")]
    L -->|"Impor transaksional"| P
```

| Bagian | Lokasi | Tanggung jawab |
| --- | --- | --- |
| Aplikasi web | [web/src/app/](web/src/app/), [web/src/lib/](web/src/lib/), [web/src/components/](web/src/components/) | Next.js 16 App Router, TypeScript, Tailwind 4. UI, Route Handlers, server action admin, sesi dan izin, form PRA-RKA, cetak bergaya SIPD, penampil PDF, ekspor Excel (ExcelJS). |
| Basis data | [Skema Prisma](web/prisma/schema.prisma), [migrasi](web/prisma/migrations/) | Prisma 7 dan PostgreSQL. Worker dan tools memakai SQL langsung melalui psycopg. |
| Worker | [worker/worker.py](worker/worker.py), [worker/notifikasi.py](worker/notifikasi.py) | Satu loop untuk empat antrean: dokumen Modul B, pra-cek PRA-RKA, pencocokan cetakan SIPD, dan pengiriman outbox notifikasi. |
| Ekstraksi dan aturan | [ekstraksi_sipd.py](tools/ekstraksi_sipd.py), [verify_dppa.py](tools/verify_dppa.py), [pra_rka_doc.py](tools/pra_rka_doc.py), [cocok_sipd.py](tools/cocok_sipd.py), [kamus.json](data/rules/kamus.json) | Membaca sel tabel PDF dengan pdfplumber, menjalankan aturan deterministik, membentuk isian PRA-RKA ke struktur hasil ekstraksi, dan membandingkan PRA-RKA dengan cetakan SIPD. |
| Pipeline master | [tools/](tools/), [scope.json](data/manifest/scope.json) | Ekstraksi halaman sumber, konsolidasi, paket validasi BPKAD, impor master, impor SKPD SIPD, dan impor penandaan. |

## 2. Akun, peran, dan akses

- **Login** memakai akun lokal NIP + kata sandi (`POST /auth/masuk`) yang dibuat admin di `/admin/pengguna`, Kepala SKPD di `/pengguna-skpd` (khusus Operator dan Kepala Bidang SKPD-nya), atau lewat `tools/pengguna.py`. Hash kata sandi memakai scrypt ([sandi.ts](web/src/lib/sandi.ts)). Lima kegagalan berturut-turut mengunci akun selama 15 menit, dan percobaan per perangkat juga dibatasi. Kata sandi sementara wajib diganti di `/akun/sandi`.
- **Sesi** berupa cookie JWT HttpOnly `vrka_session` berumur delapan jam, dengan atribut Secure di produksi. [auth.ts](web/src/lib/auth.ts) membaca pengguna dari basis data setiap permintaan. Sesi tidak berlaku jika akun nonaktif atau sesi terbit sebelum `sandi_diubah_at`.
- **SSO SIAPTUBA** (`/auth/siaptuba`) masih ada di kode, tetapi tombolnya hanya muncul jika `SIAPTUBA_BASE_URL` dan `SIAPTUBA_CLIENT_ID` diisi. Produksi tidak memakainya (PRD D41). **Login dev** (`/auth/dev`) aktif dengan `AUTH_DEV_LOGIN=true`. Di produksi login dev diabaikan kecuali `AUTH_DEV_LOGIN_PRODUCTION=true` di server uji yang seluruh situsnya dilindungi kata sandi proxy.
- **Penjaga akses**: halaman dan server action memakai `requireUser(peran)`, yang mengarahkan ke `/login`, `/akun/sandi`, atau `/akses` dan memberi 404 untuk peran di luar wewenang. Route Handler memakai `apiUser(peran)`, yang menjawab 401/403 JSON. Kelompok peran ada di [peran.ts](web/src/lib/peran.ts).

| Peran | Lingkup | Wewenang utama |
| --- | --- | --- |
| `operator_skpd` | bidang | Membuat, mengubah (status `DRAFT`/`REVISI`), dan mengajukan PRA-RKA bidangnya, serta menghapusnya selama masih `DRAFT` (D52). Mengunggah cetakan SIPD untuk pencocokan. |
| `kepala_bidang` | bidang | Menyetujui atau mengembalikan PRA-RKA bidangnya pada tahap `DIAJUKAN_KABID`. Ikut menyusun (D55): membuat, mengubah (`DRAFT`/`REVISI`/`DIAJUKAN_KABID`), mengajukan langsung ke `DIAJUKAN_KADIS` dengan tanda tangan tahap `KEPALA_BIDANG`, menghapus `DRAFT`, dan mengunggah cetakan SIPD. |
| `kepala_skpd` | SKPD | Melihat seluruh PRA-RKA SKPD, mengubah pada `DRAFT`/`REVISI`/`DIAJUKAN_KADIS`, menghapus yang masih `DRAFT` (alasan wajib, bidang diberi tahu; D52), menyetujui tahap `DIAJUKAN_KADIS`, mengelola bidang, mengelola akun `operator_skpd`/`kepala_bidang` di SKPD-nya (`/pengguna-skpd`, nonaktifkan dan reset sandi; NIP pegawai SKPD lain menurut SIAPTUBA ditolak; D54), dan melihat pagu. |
| `verifikator_bapperida` | lintas SKPD | Memeriksa PRA-RKA tahap `DIAJUKAN_BAPPERIDA` dan mengisi pagu SKPD. |
| `verifikator_bpkad` | lintas SKPD | Memeriksa PRA-RKA tahap `DIAJUKAN_BPKAD` dan memakai Modul B. |
| `admin` | semua | Mengelola pengguna, SKPD, dan bidang, serta melihat dan memeriksa semua tahap. |
| `none` | — | Belum diberi akses; diarahkan ke `/akses`. |

**Tanda air jejak**: semua halaman setelah login dan halaman cetak memuat lapisan [Watermark](web/src/components/Watermark.tsx) berisi "RAHASIA", nama, NIP, dan waktu WIB (jam diperbarui di klien). Watermark digambar sebagai gambar SVG latar, sehingga tidak ikut tersalin dan tidak terbaca ekstraktor PDF; pencocokan cetakan tetap berjalan. Ekspor Excel ditandai lewat [jejakExcel.ts](web/src/lib/jejakExcel.ts): properti berkas, header/footer setiap sheet, dan satu baris terlihat. Pembukaan halaman cetak dicatat di audit sebagai `lihat_cetak`. Watermark ini berfungsi sebagai pencegah dan alat penelusuran, bukan penghalang. Unduhan PDF asli Modul B belum diberi stempel. Tanda air layar dan cetakan dapat dimatikan dengan `TANDA_AIR=off` (cukup restart container web); jejak Excel dan audit tetap berjalan.

**Saran AI** (D51): `POST /api/pra-rka/[id]/saran` dengan `{kolom, isian, baris?, rincian}` (kolom `lokasi`, `kelompokSasaran`, `capaian`, `hasil`, `keterangan`, `rincian`) hanya untuk yang lolos `bisaEdit`. Route menyusun konteks dari basis data (hierarki, kinerja & indikator `master_subkegiatan`, sumber dana, uraian & keterangan `master_rekening`) ditambah teks isian yang belum disimpan, tanpa harga/alokasi/identitas, lalu [saranAi.ts](web/src/lib/saranAi.ts) memanggil OpenRouter `chat/completions` (JSON, `provider.data_collection=deny`, batas waktu 30 detik) dan memvalidasi 3 usulan dengan zod. Aktif bila `OPENROUTER_API_KEY` ada dan `SARAN_AI` bukan `off`; batas 15 permintaan/menit per akun di memori proses; audit `saran_ai` mencatat kolom, model, durasi, dan token, bukan isi.

**Pencarian makna kode rekening** (D53): tabel `rekening_cari` (pgvector, `vector(768)`, indeks HNSW cosine) berisi teks sumber, pengetahuan AI, dan embedding per kode rekening belanja aktif. Tabel ini terpisah dari master dan tanpa foreign key, sehingga `TRUNCATE` importer master tidak terhalang; master Kepmendagri tidak pernah diubah. [perkaya_rekening.py](tools/perkaya_rekening.py) mengisinya (LLM per batch 20 kode, lalu embedding `google/gemini-embedding-001`), melewati kode yang teks sumber & modelnya tidak berubah, dan menghapus baris kode yang tidak lagi aktif. **Jalankan ulang setelah impor master.** `GET /api/master/rekening/makna?q=` meminta LLM menjelaskan kueri dalam satu kalimat (mis. nama produk "zoom"), membuat embedding-nya, lalu mengambil 12 kode aktif terdekat dengan bonus skor 0,05 bila pengetahuan AI memuat semua kata pencarian, dan mengembalikan bentuk yang sama dengan pencarian kata kunci ([rekeningPilihan.ts](web/src/lib/rekeningPilihan.ts)); aktif bersama saklar Saran AI, berbagi batas 15 permintaan/menit, dan diaudit sebagai `cari_rekening_ai`.

Hak lihat PRA-RKA diterapkan di [praRka.ts](web/src/lib/praRka.ts) (`bisaLihat`, `bisaEdit`, `bisaAjukan`, `bisaHapus`, `bisaPeriksa`, `lingkupDaftar`). Pemeriksa BAPPERIDA/BPKAD hanya melihat PRA-RKA yang sudah pernah diteruskan Kepala SKPD (`sampai_pemeriksa_at`). PRA-RKA lama tanpa bidang hanya terlihat oleh pembuatnya dan Kepala SKPD. Modul B dibatasi ke `admin` dan `verifikator_bpkad` (`AKSES.verifikasiPdf`), tanpa batas per SKPD.

## 3. Modul A — PRA-RKA

1. **Pagu**: verifikator BAPPERIDA mengisi `pagu_skpd` per tahun dan SKPD di `/pagu`. Kepala SKPD melihat angkanya di `/pagu-skpd`.
2. **Penyusunan**: operator membuat PRA-RKA per (tahun, SKPD, subkegiatan) lewat `POST /api/pra-rka`. Tahun berjalan ditetapkan `TAHUN_PRA_RKA` di [tahun.ts](web/src/lib/tahun.ts) (2028). PRA-RKA tahun lain adalah arsip (D57): `bisaEdit`, `bisaAjukan`, `bisaHapus`, `bisaPeriksa`, dan `milikOperator` menolaknya, dan API ubah, hapus, aksi, serta pencocokan menjawab 409 (`pesanArsip`). Arsip tetap dapat dilihat, dicetak, dan diekspor lewat pilihan tahun di Daftar PRA-RKA. Pilihan subkegiatan, rekening, dan sumber dana berasal dari `/api/master/*`. Hierarki nomenklatur disimpan sebagai snapshot JSON. `PUT /api/pra-rka/[id]` menyimpan isian dan rincian, dan total dihitung di server ([praRkaHitung.ts](web/src/lib/praRkaHitung.ts)).
3. **Pra-cek**: `POST /api/pra-rka/[id]/pracek` menetapkan `pracek_status = ANTRE`. Worker mengklaim baris dengan `FOR UPDATE SKIP LOCKED`, membentuk isian lewat `pra_rka_doc.bentuk_doc`, menjalankan aturan `verify_dppa` ditambah KLP (kelengkapan), PAGU, dan PND (penandaan pajak daerah), lalu menyimpan hasilnya di kolom `pracek`.
4. **Persetujuan**: `POST /api/pra-rka/[id]/aksi` dengan `ajukan`, `setujui`, atau `kembalikan`. Urutannya `DRAFT` → `DIAJUKAN_KABID` → `DIAJUKAN_KADIS` → `DIAJUKAN_BAPPERIDA` → `DIAJUKAN_BPKAD` → `DISETUJUI`. Pengembalian menuju `REVISI` dengan catatan umum atau catatan per baris (`pra_rka_catatan`). Persetujuan Kepala SKPD diteruskan ke BPKAD bila revisi terakhir berasal dari BPKAD (D33), dan selain itu ke BAPPERIDA. Setiap pengajuan menaikkan `versi` dan menyimpan snapshot isian di `pra_rka_versi`. Setiap transisi dicatat di `pra_rka_riwayat`.
5. **Tanda tangan** (D56): setiap persetujuan, dan pengajuan oleh Kepala Bidang, mengirim `setuju: true` (pernyataan dicentang). Server membuat QR berisi tautan `${APP_URL}/v/<id>` (paket `qrcode`) dan menyimpannya sebagai PNG di `pra_rka_tanda_tangan` bersama SHA-256 gambar dan SHA-256 snapshot versi yang disetujui ([tandaTangan.ts](web/src/lib/tandaTangan.ts)). Halaman [/v/[id]](web/src/app/v/[id]/page.tsx) wajib login (`/login?lanjut=` hanya menerima `/v/<uuid>`), mengecek ulang kedua hash, dan mencatat audit `verifikasi_ttd`. Tanda tangan kanvas lama tetap tersimpan dan tampil.
6. **Cetak dan ekspor**: `/cetak/pra-rka/[id]` meniru tata letak Cetak RKA Rincian Belanja SIPD. `GET /api/pra-rka/[id]/ekspor` menghasilkan Excel.
7. **Pencocokan SIPD**: setelah `DISETUJUI`, operator pemilik mengunggah cetakan RKA SIPD ke `POST /api/pra-rka/[id]/pencocokan`. PDF disimpan di `UPLOAD_DIR/pencocokan/<tahun>/<sha256>.pdf`. Worker mengekstrak PDF dengan profil RKA dan membandingkannya lewat `cocok_sipd.py`. Selisih angka/kode atau item yang hilang menjadi `TIDAK_SESUAI`, sedangkan selisih teks hanya menjadi catatan.
8. **Notifikasi**: transisi alur, penghapusan, dan hasil pencocokan menulis `notifikasi_outbox` ([notifikasi.ts](web/src/lib/notifikasi.ts)). Worker mengirimnya ke `SIAPTUBA_NOTIF_URL` dengan header `X-Signature` HMAC-SHA256. Backoff dimulai 30 detik dan berlipat dua sampai satu jam, dengan maksimal 10 percobaan. Jika URL atau secret kosong, notifikasi tetap tersimpan di outbox tetapi tidak dikirim. Penerima diidentifikasi dengan `users.siaptuba_id`, yang ditautkan dari tabel `profiles` SIAPTUBA berdasarkan NIP ([siaptubaDb.ts](web/src/lib/siaptubaDb.ts)).

## 4. Modul B — verifikasi PDF SIPD

1. Verifikator memilih profil `DPA` atau `RKA`, tahun anggaran, dan tanggal acuan. `DPA` mencakup DPA, Perubahan DPA, dan DPPA pergeseran. `RKA` mencakup RKA-Belanja SKPD murni dan perubahan. Parser bekerja pada rincian satu subkegiatan.
2. `POST /api/dokumen` memeriksa metadata, batas 25 MB, dan awalan `%PDF-`. Web menghitung SHA-256, menyimpan PDF di `UPLOAD_DIR/<tahun unggah>/<sha256>.pdf`, dan membuat baris `documents` berstatus `DRAFT`. Unggahan identik mendapat HTTP 409.
3. Worker mengklaim `DRAFT` tertua dengan `FOR UPDATE SKIP LOCKED`, lalu menetapkan `EXTRACTING`. PDF dengan lapisan teks minim masuk `EXTRACTED_NEEDS_REVIEW`. Profil yang keliru atau tahun pada kop yang bertentangan dapat menyebabkan `FAILED`.
4. Parser memetakan kolom dari label tabel dan membentuk header, indikator, rekening, item, dan total. Profil `DPA` juga membaca realisasi bulanan dan tanggal dokumen.
5. Mesin mencocokkan master dan menjalankan `VR-01` sampai `VR-21` serta `ORG`. `VR-20` belum dievaluasi. Cakupan mencatat aturan yang dilewati beserta alasannya. Dalam satu transaksi, worker mengganti temuan, menyimpan skor, jumlah per severity, versi mesin, dan status `VALIDATED`.
6. Halaman `/dokumen/[id]` membaca progres dari `GET /api/dokumen/[id]`. PDF disajikan lewat `GET /api/dokumen/[id]/pdf`, dan `GET /api/dokumen/[id]/ekspor` menghasilkan Excel.
7. `PATCH /api/temuan/[id]` memperbarui keputusan review dan skor dalam satu transaksi. Jika semua temuan sudah ditangani, dokumen menjadi `REVIEWED`; membuka kembali temuan mengembalikannya ke `VALIDATED`.

Klaim `EXTRACTING`/`EXTRACTED` yang macet lebih dari 15 menit ditandai `FAILED`. Saat start, worker mengembalikan pra-cek dan pencocokan berstatus `PROSES` ke `ANTRE`. `POST /api/dokumen/[id]/ulang` mengantrekan ulang dokumen dan menghapus temuan serta review sebelumnya. Admin dapat menghapus dokumen lewat `DELETE /api/dokumen/[id]`.

## 5. Master Kepmendagri dan aturan

Master mencakup Kepmendagri 050-5889/2021 ditambah Perubahan I–IV.

- [Manifest](data/manifest/scope.json) menentukan nama PDF, rentang halaman, dan sifat `snapshot`/`diff` per pasangan dokumen dan bagian. Bagian C memuat hierarki dan subkegiatan kabupaten/kota, G organisasi, H sumber pendanaan, dan J rekening, beserta daftar penonaktifannya.
- `extract_master.py` dan `extract_lampiran.py` menghasilkan CSV. `consolidate.py` dan `consolidate_lampiran.py` membangun `master.sqlite` dan `lampiran.sqlite` dengan halaman asli, status, masa berlaku, dan riwayat. [import_master_pg.py](tools/import_master_pg.py) men-`TRUNCATE` lalu mengisi ulang tabel master dan regulasi dalam satu transaksi, dan mencatat hash serta jumlah baris di `master_imports`.
- `impor_penandaan.py` mengisi `master_penandaan` dari lampiran Pedoman APBD 2027 untuk rule PND. `impor_skpd_sipd.py` menyamakan tabel `skpd` dengan daftar SKPD SIPD.
- Kode rekening dan sumber pendanaan mengikuti lebar segmen kanonis. Pencarian subkegiatan dapat memakai pola `X.XX` setelah pencarian persis gagal. Konflik pemutakhiran dan penonaktifan menghasilkan Warning VR-02, sedangkan kode nonaktif pada tanggal acuan menghasilkan Error VR-02. Saran pengganti bersifat heuristik.
- Semua master berstatus `provisional` sampai divalidasi BPKAD.

Tahun anggaran, tanggal dokumen, dan tanggal acuan dipisah. VR-02 memakai tanggal acuan, sedangkan VR-21 juga memakai tanggal dokumen. Rumus skor ada di Python untuk hasil awal dan di [rules.ts](web/src/lib/rules.ts) untuk review; keduanya harus selaras.

## 6. Kontrak data antarkomponen

| Data | Kontrak |
| --- | --- |
| `documents`, `findings` | Antrean dan hasil Modul B: status, progres JSON (kode langkah di [progress.ts](web/src/lib/progress.ts)), hasil ekstraksi, skor, cakupan, versi mesin, temuan, dan keputusan review. |
| `pra_rka`, `pra_rka_rincian` | Isian dan rincian PRA-RKA, status alur, `versi`, `pracek_status`, dan hasil `pracek` JSON `{temuan, cakupan, skor, versi_mesin}`. Unik per (tahun, SKPD, subkegiatan). |
| `pra_rka_riwayat`, `pra_rka_versi`, `pra_rka_catatan`, `pra_rka_tanda_tangan` | Jejak transisi, snapshot isian per pengajuan, catatan per baris dari pemeriksa, dan tanda tangan yang terikat pada hash snapshot. |
| `pencocokan_sipd` | Antrean pencocokan cetakan SIPD per versi yang disetujui (`ANTRE` → `PROSES` → `SESUAI`/`TIDAK_SESUAI`/`GAGAL`) beserta selisihnya. |
| `notifikasi_outbox` | Antrean notifikasi (`ANTRE` → `TERKIRIM`, `GAGAL` bila percobaan habis, atau `DILEWATI` bila tidak ada penerima bertaut akun SIAPTUBA), percobaan, waktu kirim berikutnya, dan penerima `users.siaptuba_id`. |
| `skpd`, `bidang`, `pagu_skpd`, `pegawai` | SKPD dari daftar SIPD (dikelola admin), bidang per SKPD, dan pagu per tahun. `pegawai` adalah salinan lama yang tidak disinkronkan lagi. |
| `users`, `audit_logs` | Akun lokal (NIP, hash sandi, penguncian, peran, SKPD, bidang, tautan SIAPTUBA) dan catatan aksi seperti login, unggah, review, ekspor, proses ulang, transisi PRA-RKA, dan penghapusan. |
| `master_*`, `regulations`, tabel riwayat | Data konsolidasi untuk worker, pra-cek, dan katalog. Struktur kolomnya dipakai bersama oleh migrasi, importer, Prisma, dan SQL Python. |

`engine_version` adalah hash pendek dari `verify_dppa.py`, `kamus.json`, dan `pra_rka_doc.py`. Parser, `cocok_sipd.py`, dan identitas impor master berada di luar hash tersebut, dan hasil verifikasi belum diikat ke `master_imports`.

## 7. Deployment dan operasi

- [Docker Compose](docker-compose.yml) menjalankan `verifikasi-rka-web` (Node 22) dan `verifikasi-rka-worker` (Python 3.12) dengan volume unggahan bersama di jaringan Docker eksternal `proxy`. Web tidak membuka port host; Nginx Proxy Manager meneruskan `maduaro.tulangbawangkab.go.id` (dan domain lama `verifikasi-rka.tulangbawangkab.go.id`) ke `verifikasi-rka-web:3000`. Redirect aplikasi selalu memakai `APP_URL`.
- PostgreSQL berada di luar Compose, yaitu container `postgres_db` di jaringan yang sama. Port 5432 container itu juga terbuka di host, jadi koneksi dari luar server langsung mengenai basis data produksi.
- Satu `.env` di root dipakai web, worker, dan tools (`web/.env` adalah symlink). Rujukan konfigurasi ada di [.env.example](.env.example).
- Urutan rilis: terapkan migrasi, impor master bila berubah, lalu `docker compose up -d --build`. Cadangan perlu memasangkan PostgreSQL dan volume unggahan.
- Uji regresi aturan memakai `tools/test_verify_dppa.py` (SQLite atau `--pg`) dan `tools/test_korpus.py`. Alur PRA-RKA diuji `tools/test_alur_pra_rka.py`, sedangkan akun lokal dan hak lihat per bidang diuji `tools/test_akses_bidang.py`. Keduanya butuh web dan worker berjalan.
