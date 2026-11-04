# Verifikasi RKA/DPPA

Verifikasi dokumen RKA/DPPA SKPD terhadap master Kepmendagri 050-5889/2021
beserta Perubahan I–IV. Spesifikasi lengkap ada di [PRD.md](PRD.md).

## Status

Sprint 0 (master data + prototipe verifikator) selesai, dengan seluruh master
masih berstatus `provisional` sampai divalidasi BPKAD.

## Isi repo

| Path | Isi |
|------|-----|
| `PRD.md` | Product requirements |
| `docs/` | Ringkasan dokumen sumber |
| `data/manifest/scope.json` | Rentang halaman tiap bagian lampiran per dokumen, sifat snapshot/diff |
| `data/rules/kamus.json` | Kamus salah ketik & uraian tidak lazim (VR-06, VR-18) |
| `tools/` | Pipeline ekstraksi, konsolidasi, paket review, verifikator |
| `extracted/ocr.swift` | OCR halaman scan (macOS Vision) |

Tidak disimpan di git (lihat `.gitignore`): PDF sumber, `extracted/*.txt`,
dan hasil turunan di `data/raw`, `data/master`, `data/review`, `data/hasil`,
`logs`. Semuanya dapat dibangun ulang dengan langkah di bawah.

## Menjalankan

Butuh Python 3.9+ dan `pip install -r requirements.txt`. Letakkan kelima PDF
Kepmendagri (nama file sesuai `data/manifest/scope.json`) di root repo.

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

# 4. Verifikasi satu dokumen -> data/hasil/<slug>/
python3 tools/verify_dppa.py dok.pdf --tanggal-acuan 2026-11-04
python3 tools/test_verify_dppa.py       # uji regresi (butuh PDF sampel)
```
