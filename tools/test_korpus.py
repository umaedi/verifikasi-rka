#!/usr/bin/env python3
"""
Uji regresi ekstraksi pada korpus dokumen nyata (tidak disimpan di git):
  dpa/arsip/**/5.*.pdf  -> profil DPA   (rincian sub kegiatan Perubahan DPA)
  rka/*.pdf             -> profil RKA
  sampel 5.16 di root   -> profil DPA   (DPPA pergeseran)

Setiap dokumen harus: terekstrak tanpa error, lolos pemeriksaan konsistensi
(ekstraksi_sipd.periksa), dan tidak menghasilkan temuan aritmatika VR-11..VR-14
(cetakan SIPD dihitung sistem, jadi temuan aritmatika = salah baca).

Pemakaian:
    python3 tools/test_korpus.py
"""
import glob
import json
import os
import re
import sys
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import verify_dppa as v  # noqa: E402

TAHUN = 2026
ACUAN = date(2026, 11, 4)
ARITMATIKA = {"VR-11", "VR-12", "VR-13", "VR-14"}


def urut_alami(f):
    return [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", os.path.basename(f))]


def korpus():
    fs = [(f, "DPA") for f in sorted(glob.glob(os.path.join(v.ROOT, "dpa", "arsip", "*", "5.*.pdf")), key=urut_alami)]
    fs += [(f, "RKA") for f in sorted(glob.glob(os.path.join(v.ROOT, "rka", "*.pdf")))]
    sampel = os.path.join(v.ROOT, "5.16 Koordinasi Pemanfaatan Portal Pelayanan Pemerintah Daerah Yang Terintegrasi.pdf")
    if os.path.exists(sampel):
        fs.append((sampel, "DPA"))
    return fs


def main():
    fs = korpus()
    if not fs:
        sys.exit("Korpus kosong: letakkan PDF di dpa/arsip/ dan rka/ (lihat docstring).")
    with open(v.KAMUS, encoding="utf-8") as f:
        kamus = json.load(f)
    mst = v.Master()
    gagal = 0
    for path, jenis in fs:
        nama = os.path.basename(path)[:60]
        try:
            doc = v.extract(path, jenis, TAHUN)
            temuan, _ = v.validate(doc, mst, kamus, ACUAN)
        except Exception as e:  # dilaporkan per dokumen; korpus tetap diuji seluruhnya
            print(f"GAGAL {jenis} {nama}: {type(e).__name__}: {e}")
            gagal += 1
            continue
        masalah = doc["masalah"] + [f"temuan aritmatika {t['rule_id']}: {t['pesan']}"
                                    for t in temuan if t["rule_id"] in ARITMATIKA]
        if masalah:
            gagal += 1
            print(f"GAGAL {jenis} {nama}: " + "; ".join(masalah[:3]))
        else:
            print(f"OK    {jenis} {nama} ({len(doc['rekening'])} rekening, {len(doc['item'])} item)")
    print(f"\n{len(fs) - gagal}/{len(fs)} dokumen lolos")
    sys.exit(1 if gagal else 0)


if __name__ == "__main__":
    main()
