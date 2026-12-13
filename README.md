# MADUARO TUBA

**Manajemen Data keuangan dan Rencana Organisasi Tulang Bawang** —
_Merajut Usulan, Menyelaraskan Anggaran, Membangun Tulang Bawang_

Fungsi utama:

1. Penginputan usulan PRA-RKA seluruh OPD.
2. Penyesuaian usulan dengan pagu indikatif.
3. Sinkronisasi program, kegiatan, dan subkegiatan.
4. Verifikasi dan reviu usulan anggaran.
5. Pengendalian konsistensi perencanaan dan penganggaran.
6. Penyediaan data sebagai bahan penyusunan RKA.

Nama teknis (repo, domain, slug integrasi SIAPTUBA, container) tetap `verifikasi-rka`.

Verifikasi DPPA/RKA-SKPD terhadap master Kepmendagri 050-5889/2021 beserta
Perubahan I–IV. Spesifikasi lengkap ada di [PRD.md](PRD.md). Aplikasi berdiri
sendiri dan ditautkan dari portal SIAPTUBA sebagai modul eksternal. Login memakai
akun lokal (NIP + kata sandi) yang dikelola admin; SSO SIAPTUBA
([docs/integrasi-siaptuba.md](docs/integrasi-siaptuba.md)) tidak dipakai untuk saat ini.

## Status

- Sprint 0 selesai: master data (status `provisional`, menunggu validasi BPKAD).
- Fase A selesai: aplikasi web + worker (unggah → verifikasi → review → ekspor Excel).
- PRA-RKA P0–P2 & P4 selesai: pagu SKPD (BAPPERIDA) → operator bidang susun → pra-cek → ajukan →
  Kepala Bidang → Kepala SKPD → BAPPERIDA → BPKAD (tanda tangan di setiap persetujuan) → cetak bergaya SIPD → input SIPD
  → pencocokan cetakan SIPD; akun lokal NIP + kata sandi; notifikasi lewat SIAPTUBA.
- Fase B (AI agent pendamping verifikasi) belum dimulai.

## Arsitektur

```
SIAPTUBA ──kartu eksternal + SSO──► web/      Next.js 16 + Prisma 7 (UI, API, login)
                                      │
                                 PostgreSQL ◄── worker/  Python: antrean dokumen,
                                 (master,        memanggil tools/verify_dppa.py
                                  dokumen,
                                  temuan)  ◄── tools/import_master_pg.py
                                                 (master hasil pipeline tools/)
```

| Path                                                                           | Isi                                                                                                                                 |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `web/`                                                                         | Aplikasi Next.js: halaman Beranda, Unggah, Hasil verifikasi, Cara Kerja, Master Data, Pengguna; skema DB `web/prisma/schema.prisma` |
| `worker/worker.py`                                                             | Worker antrean (tabel `documents`, `FOR UPDATE SKIP LOCKED`), memperbarui progres per langkah; pra-cek PRA-RKA, pencocokan SIPD     |
| `worker/notifikasi.py`                                                         | Pengirim `notifikasi_outbox` ke SIAPTUBA (HMAC, percobaan ulang)                                                                    |
| `tools/cocok_sipd.py`                                                          | Pembanding PRA-RKA disetujui vs hasil ekstraksi cetakan RKA SIPD                                                                    |
| `tools/cetak_pdf.mjs`                                                          | Render halaman cetak PRA-RKA ke PDF via Chrome headless (dipakai uji alur)                                                          |
| `tools/ekstraksi_sipd.py`                                                      | Ekstraksi cetakan SIPD berbasis sel tabel; profil `DPA` / `RKA` sesuai pilihan pengguna, pemeriksaan konsistensi hasil              |
| `tools/verify_dppa.py`                                                         | Rule VR-01..VR-21 atas hasil ekstraksi (master SQLite atau PostgreSQL)                                                              |
| `tools/import_master_pg.py`                                                    | Memuat `data/master/*.sqlite` ke PostgreSQL                                                                                         |
| `tools/extract_*.py`, `tools/consolidate*.py`, `tools/build_review_packets.py` | Pipeline master dari PDF Kepmendagri                                                                                                |
| `data/manifest/scope.json`                                                     | Rentang halaman tiap bagian lampiran per dokumen, sifat snapshot/diff                                                               |
| `data/rules/kamus.json`                                                        | Kamus salah ketik & uraian tidak lazim (VR-06, VR-18)                                                                               |

Tidak disimpan di git: PDF sumber, `.env`, `storage/` (unggahan), dan hasil turunan
`extracted/*.txt`, `data/raw`, `data/master`, `data/review`, `data/hasil`, `logs`.

## Konfigurasi

Satu berkas `.env` di root repo dipakai web, worker, dan tools (`web/.env` adalah
symlink ke `../.env`). Salin dari [.env.example](.env.example).

## Menjalankan (pengembangan)

Butuh Python 3.9+, Node 22, dan akses ke PostgreSQL.

```sh
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cd web && npm install && ln -sf ../.env .env
npx prisma migrate deploy && npx prisma generate && npx next typegen && cd ..
.venv/bin/python tools/import_master_pg.py        # butuh data/master/*.sqlite (lihat Pipeline master)
.venv/bin/python tools/impor_skpd_sipd.py "data/excel/SKPD SIPD.xlsx" --tulis  # SKPD sesuai daftar SIPD
.venv/bin/python tools/impor_penandaan.py --tulis   # penandaan sumber dana pajak daerah (PDF di docs/)
.venv/bin/python tools/perkaya_rekening.py         # indeks pencarian makna kode rekening (OpenRouter; ulangi setelah impor master)

.venv/bin/python worker/worker.py                  # terminal 1
cd web && npm run dev                              # terminal 2 → http://localhost:3000
```

Buat admin pertama, lalu kelola akun lain, SKPD, dan bidang dari menu Admin
(operator dan kepala bidang wajib punya bidang):

```sh
python3 tools/pengguna.py buat --nip 198001012005011001 --nama "Nama Admin" --peran admin
# di server: docker exec -it verifikasi-rka-worker python tools/pengguna.py buat ...
```

Kata sandi sementara dicetak sekali dan wajib diganti saat pertama masuk. `tools/pengguna.py`
butuh Python dengan `hashlib.scrypt` (OpenSSL); Python bawaan Xcode (LibreSSL) tidak punya.

Untuk pengembangan, `AUTH_DEV_LOGIN=true` di `.env` menampilkan login dev tanpa kata sandi
(pilih peran, SKPD, bidang); dinonaktifkan bila `NODE_ENV=production` kecuali
`AUTH_DEV_LOGIN_PRODUCTION=true` di server uji coba yang dilindungi kata sandi proxy.

Notifikasi push memakai endpoint SIAPTUBA `POST /api/integrasi/verifikasi-rka/notifikasi`
(branch SIAPTUBA `feature/notifikasi-verifikasi-rka`). Isi `SIAPTUBA_NOTIF_URL` dan
`SIAPTUBA_NOTIF_SECRET` (= `VERIFIKASI_RKA_NOTIF_SECRET` di SIAPTUBA); bila kosong, notifikasi
tetap tercatat di `notifikasi_outbox` tetapi tidak dikirim.

## Deployment on-prem

```sh
cd web && npx prisma migrate deploy && cd ..       # sekali per rilis skema
.venv/bin/python tools/import_master_pg.py         # setiap master diperbarui
docker compose up -d --build                       # web :3000 + worker, volume unggahan bersama
```

## Pipeline master

Letakkan kelima PDF Kepmendagri (nama file sesuai `data/manifest/scope.json`) di root repo.

```sh
# 1. Ekstraksi mentah -> data/raw/<tahun>-<bagian>.csv
#    C/PENONAKTIFAN_C: extract_master.py; G/H/J/PENONAKTIFAN_H/K: extract_lampiran.py
python3 tools/extract_master.py extract --doc 2026 --section C --out data/raw/2026-C.csv
python3 tools/extract_lampiran.py extract --doc 2026 --section J --out data/raw/2026-J.csv
#    ... ulangi untuk setiap pasangan dokumen × bagian di scope.json

# 2. Konsolidasi -> data/master (CSV + master.sqlite / lampiran.sqlite)
python3 tools/consolidate.py            # sub-kegiatan + hierarki
python3 tools/consolidate_lampiran.py   # organisasi, sumber dana, rekening

# 3. Paket uji untuk validasi BPKAD -> data/review
python3 tools/build_review_packets.py

# 4. Muat ke PostgreSQL aplikasi
.venv/bin/python tools/import_master_pg.py
```

## Uji

```sh
python3 tools/test_verify_dppa.py                  # mesin, master SQLite (butuh PDF sampel)
python3 tools/test_korpus.py                       # ekstraksi 31 dokumen nyata (dpa/arsip, rka/; tidak di git)
.venv/bin/python tools/test_alur_pra_rka.py        # alur PRA-RKA lewat API (web + worker berjalan, login dev; Chrome untuk uji pencocokan)
python3 tools/test_akses_bidang.py                 # akun lokal, hak lihat per bidang, penguncian (web berjalan; Python dgn scrypt)
set -a; . ./.env; set +a
.venv/bin/python tools/test_verify_dppa.py --pg    # mesin, master PostgreSQL
cd web && npx next typegen && npx tsc --noEmit && npx eslint src
```

`npx next typegen` membuat tipe global rute Next.js (`PageProps`, `LayoutProps`,
`RouteContext`). Tanpa langkah ini, `tsc` gagal pada clone baru yang belum pernah
menjalankan `npm run dev` atau `npm run build`.

## Otomasi penyusunan PRA-RKA (demo)

`tools/otomasi/susun_pra_rka.mjs` menjalankan Chrome terpasang dan mengisi PRA-RKA seperti operator:
login → pilih sub kegiatan → Buat PRA-RKA → isi indikator & rincian → Simpan → Pra-cek → Ajukan
ke Kepala Bidang. Skrip memilih skenario pertama yang sub kegiatannya belum dipakai SKPD operator
dan berhenti tanpa mengajukan bila pra-cek menemukan Error. Data dibuat sungguhan di `--url`.

```sh
cd tools/otomasi && npm install                     # sekali (playwright-core, tanpa unduh browser)
PRA_RKA_SANDI='…' node susun_pra_rka.mjs --nip <NIP operator> [--skenario 1..3] [--lambat 400] [--tahan]
```

## Data SKPD & pegawai

```sh
# SKPD disamakan dengan daftar SKPD SIPD (Excel "<kode> <nama>"; tanpa --tulis = pratinjau)
.venv/bin/python tools/impor_skpd_sipd.py "data/excel/SKPD SIPD.xlsx" --tulis
```

Data pegawai tidak disalin: saat admin menambah akun, tombol **Data pegawai** mencari NIP
langsung di tabel `profiles` SIAPTUBA (`SIAPTUBA_DB_URL`, hanya SELECT). Akun ditautkan ke
`users.id` SIAPTUBA (penerima notifikasi) saat disimpan admin atau saat pengguna masuk.
