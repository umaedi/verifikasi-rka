# Panduan kerja repositori MADUARO TUBA (verifikasi-rka)

Berlaku untuk seluruh repositori. Untuk perubahan di `web/`, ikuti juga [web/AGENTS.md](web/AGENTS.md), termasuk kewajiban membaca dokumentasi Next.js yang terpasang sebelum menulis kode web.

## Mulai dari sini

- Baca [README](README.md) untuk menjalankan aplikasi, [ARCHITECTURE.md](ARCHITECTURE.md) untuk modul, peran, dan kontrak antarproses, serta [PRD.md](PRD.md) untuk perilaku produk dan keputusan (D1–D50).
- Aplikasi punya dua modul: **Modul A PRA-RKA** (penyusunan dan persetujuan berjenjang sebelum input SIPD) dan **Modul B** (verifikasi PDF cetakan SIPD). Cek "Ringkasan status implementasi" di awal PRD sebelum menganggap suatu fitur sudah tersedia.
- Gunakan kode, migrasi, dan pengujian yang ada untuk memastikan perilaku berjalan.
- Gunakan Bahasa Indonesia untuk teks antarmuka, pesan pengguna, temuan, dan dokumentasi produk. Pertahankan istilah SIPD, BPKAD, BAPPERIDA, SKPD, RKA, PRA-RKA, DPA, dan DPPA sesuai konteks.

## Basis data dan server

- `172.16.4.36:5432/verifikasi_rka` adalah **basis data produksi** (container `postgres_db` di main-server). Belum ada basis data pengembangan terpisah. Batasi diri pada `SELECT`, dan minta persetujuan sebelum menjalankan perintah yang menulis, migrasi, proses ulang, atau impor master (importer melakukan `TRUNCATE`).
- Jangan menjalankan `worker/worker.py` lokal terhadap basis data produksi, karena worker itu ikut mengambil antrean produksi.
- Produksi berjalan di `~/apps/verifikasi-rka` pada main-server (salinan berkas, bukan repo Git) dan dilayani di `maduaro.tulangbawangkab.go.id`. Di dalam jaringan Docker, `DATABASE_URL` server memakai host `postgres_db`. Jangan men-deploy dari repo tanpa membandingkan isinya dengan server lebih dulu.

## Lokasi perubahan

| Pekerjaan | Mulai dari |
| --- | --- |
| Penyusunan, alur, dan hak lihat PRA-RKA | `web/src/lib/praRka*.ts`, `web/src/app/(app)/pra-rka/`, `web/src/app/api/pra-rka/`, `web/src/components/pra-rka/` |
| Pra-cek dan pencocokan cetakan SIPD | `tools/pra_rka_doc.py`, `tools/cocok_sipd.py`, `worker/worker.py`, `tools/test_alur_pra_rka.py` |
| Tanda tangan, cetak, dan ekspor PRA-RKA | `web/src/lib/{tandaTangan,cetakPraRka}.ts`, `web/src/app/cetak/`, `web/src/app/api/pra-rka/[id]/ekspor/` |
| Notifikasi SIAPTUBA | `web/src/lib/notifikasi.ts`, `worker/notifikasi.py`, model `NotifikasiOutbox` |
| Akun, sesi, peran, dan akses | `web/src/lib/{auth,api,session,sandi,peran}.ts`, `web/src/app/auth/`, `web/src/app/(app)/admin/`, `tools/pengguna.py`, `tools/test_akses_bidang.py` |
| SKPD, bidang, pagu, dan pegawai | `web/src/lib/{pagu,paguAksi,bidangAksi,siaptubaDb}.ts`, `tools/impor_skpd_sipd.py` |
| Unggah, review, progres, dan ekspor Modul B | `web/src/app/(app)/{unggah,verifikasi,dokumen}/`, `web/src/app/api/{dokumen,temuan}/`, `web/src/lib/progress.ts` |
| Profil ekstraksi PDF SIPD | `tools/ekstraksi_sipd.py`, `tools/test_korpus.py` |
| Ruleset, kamus, dan skor | `tools/verify_dppa.py`, `data/rules/kamus.json`, `web/src/lib/rules.ts`, `tools/test_verify_dppa.py` |
| Master, penandaan, dan penonaktifan | `data/manifest/scope.json`, `tools/extract_*.py`, `tools/consolidate*.py`, `tools/import_master_pg.py`, `tools/impor_penandaan.py` |
| Skema dan deployment | `web/prisma/schema.prisma`, `web/prisma/migrations/`, `.env.example`, `docker-compose.yml` |

## Invarian saat mengubah kode

- Pertahankan pemisahan tahun anggaran, tanggal dokumen, dan tanggal acuan. Periksa sumber asli ketika mengubah aturan masa berlaku, status kode, atau rujukan. Gunakan rentang halaman dan sifat `snapshot`/`diff` dari manifest. Pertahankan nomor halaman asli, format kode kanonis, dan kode dari sumber bila tersedia.
- Pertahankan perlakuan `konflik` sebagai kasus yang perlu konfirmasi BPKAD, penanda `master_provisional`, dan sifat heuristik saran pengganti. Untuk rule yang belum bisa dijalankan, simpan alasannya pada cakupan. Pertahankan keselarasan skor dan status review antara Python dan TypeScript. Potongan skor dihitung untuk `OPEN` dan `ACCEPT`.
- Pra-cek PRA-RKA memakai rule `verify_dppa` apa adanya melalui `pra_rka_doc.bentuk_doc`. Rule khusus PRA-RKA (KLP, PAGU, PND) berada di `pra_rka_doc.py`, yang ikut menentukan `engine_version`.
- Perubahan alur PRA-RKA harus menjaga urutan tahap di `TAHAP`, kenaikan `versi` dan snapshot `pra_rka_versi` pada setiap pengajuan, riwayat transisi, tanda tangan yang terikat pada hash snapshot, dan notifikasi outbox dalam transaksi yang sama.
- Periksa commit transaksi, proses ulang, dan klaim bersamaan (`FOR UPDATE SKIP LOCKED`) saat menyentuh antrean `documents`, `pra_rka.pracek_status`, `pencocokan_sipd`, atau `notifikasi_outbox`. Selaraskan enum, kolom, kode progres, migrasi, SQL worker, UI, dan ekspor ketika kontrak data berubah. Gunakan migrasi baru untuk perubahan skema dan perhitungkan data lama.
- Gunakan `requireUser(peran)` untuk halaman dan server action, dan `apiUser(peran)` untuk Route Handler. Hak lihat dan ubah PRA-RKA melalui `bisaLihat`, `bisaEdit`, `bisaHapus`, `bisaPeriksa`, dan `lingkupDaftar` di `praRka.ts`, bukan pemeriksaan peran langsung. Pertahankan pemeriksaan izin di server, akses PDF dan tanda tangan melalui handler, serta pencatatan audit untuk aksi terkait.
- Gunakan `.env.example` untuk dokumentasi konfigurasi. Rahasia, unggahan, PDF sumber, data sampel SKPD, dan artefak master hasil ekstraksi disimpan di luar Git.

## Verifikasi perubahan

Siapkan dependensi dan konfigurasi sesuai [README](README.md). Web dan worker memakai `DATABASE_URL` dan direktori `UPLOAD_DIR` yang sama.

| Perubahan | Pemeriksaan |
| --- | --- |
| Web dan tipe Prisma | Dari `web/`, jalankan `npm ci` bila dependensi belum tersedia, `npx prisma generate` bila klien belum terbentuk, `npx next typegen` bila tipe rute Next.js (`PageProps`, `LayoutProps`, `RouteContext`) belum terbentuk, lalu `npx tsc --noEmit` dan `npm run lint -- src`. Untuk perubahan build, jalankan `npm run build`. Build Docker web mengunduh font Public Sans. |
| Parser dan aturan | Dari root, jalankan `.venv/bin/python tools/test_verify_dppa.py` untuk regresi dengan sampel DPPA dan master SQLite. Jalankan `.venv/bin/python tools/test_korpus.py` jika PDF korpus DPA/RKA dan master SQLite tersedia. |
| PRA-RKA dan akses | `tools/test_alur_pra_rka.py` (butuh web dan worker berjalan dengan login dev; Chrome untuk uji pencocokan) dan `tools/test_akses_bidang.py` (butuh web berjalan dan Python dengan `hashlib.scrypt`). Keduanya menulis data, jadi jangan jalankan terhadap basis data produksi. |
| Worker, migrasi, dan impor | Butuh basis data non-produksi: jalankan `npx prisma migrate deploy` dari `web/`, impor master, lalu `.venv/bin/python tools/test_verify_dppa.py --pg` dari root. `worker/worker.py --once` menguras antrean yang tersedia lalu keluar. |
| Dokumentasi | Periksa target tautan relatif, path dan perintah yang dicantumkan, serta kesesuaian status fitur dengan kode. |

Sebutkan data atau layanan yang belum tersedia saat melaporkan hasil uji. Perbarui [ARCHITECTURE.md](ARCHITECTURE.md) pada perubahan kontrak dan operasi, serta [PRD.md](PRD.md) pada perubahan kebutuhan, perilaku yang terlihat pengguna, atau status rilis.
