#!/usr/bin/env python3
"""
Impor "Penandaan Penggunaan Hasil Penerimaan Pajak Daerah untuk Kegiatan yang Telah Ditentukan"
(lampiran Pedoman Penyusunan APBD 2027) dari PDF di docs/ ke tabel master_penandaan.

Setiap PDF berisi:
  a. Sub Kegiatan      -> kolom kanan (Kepmendagri 900.1-861/2026) dipakai; kolom kiri (KMK) diabaikan
  b. Sumber Dana       -> kode sumber dana pajak yang ditandai
  c. Rekening Pendapatan (tidak dipakai; sisi pendapatan BPKAD)
  d. Rekening Belanja  -> hanya Pajak Rokok / Bagi Hasil Pajak Rokok (iuran JKN)

Kode di PDF berformat pendek (2.1.01.20.01.0001, 5.1.02.02.02.0002); master SIPD berformat
2.1.01.20.001.00001, jadi dinormalkan. Induk sumber dana (mis. 2.1.01.20 Opsen PKB) ikut ditandai
bila seluruh kode aktif di bawahnya termasuk penandaan yang sama, karena SKPD dapat memilih level induk.

Bawaan hanya pratinjau; --tulis untuk menyimpan (satu transaksi, mengganti isi tabel).

    .venv/bin/python tools/impor_penandaan.py [docs/Penandaan*.pdf ...] [--tulis]
"""
import argparse
import glob
import os
import re
import subprocess
import sys

import psycopg
from psycopg.rows import dict_row

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from envfile import load_env, require  # noqa: E402

SUBKEG_RE = re.compile(r"\b\d\.\d{2}\.\d{2}\.\d\.\d{2}\.\d{4}\b")
AKUN_RE = re.compile(r"^\s*\d*\s+(\d\.\d\.\d{2}\.\d{2}\.\d{2,3}\.\d{4,5})\b")
KET_RE = re.compile(r"\s(TETAP|GANTI KODE.*|SIMPLIFIKASI.*|GANTI NOMENKLATUR.*)\s*$")
NAMA_RE = re.compile(r"Telah Ditentukan (.+?)\.pdf$")
DOKUMEN = "Pedoman Penyusunan APBD TA 2027 — Penandaan Penggunaan Hasil Penerimaan Pajak Daerah"


def kode_sipd(k):
    """2.1.01.20.01.0001 -> 2.1.01.20.001.00001 (segmen ke-5 tiga digit, ke-6 lima digit)."""
    s = k.split(".")
    if len(s) >= 5:
        s[4] = s[4].zfill(3)
    if len(s) >= 6:
        s[5] = s[5].zfill(5)
    return ".".join(s)


def teks_pdf(path):
    return subprocess.run(["pdftotext", "-layout", path, "-"], capture_output=True, text=True, check=True).stdout


def bagian(teks, awal, akhir=None):
    i = teks.find(awal)
    if i < 0:
        return ""
    j = teks.find(akhir, i) if akhir else -1
    return teks[i:j if j >= 0 else None]


def baca(path):
    teks = teks_pdf(path)
    m = NAMA_RE.search(os.path.basename(path))
    if not m:
        raise SystemExit(f"Nama berkas tidak dikenali: {path}")
    nama = m.group(1)

    # sub kegiatan: hanya kode di kolom Kepmendagri, yaitu kolom "Kode" kedua pada baris judul tabel
    # (judul diulang tiap halaman, posisinya dapat bergeser)
    sub, batas = {}, None
    for ln in bagian(teks, "a. Sub Kegiatan", "b. Sumber Dana").splitlines():
        kol = [mm.start() for mm in re.finditer(r"\bKode\b", ln)]
        if len(kol) == 2 and "Uraian" in ln:
            batas = (kol[0] + kol[1]) // 2 + 20
            continue
        if batas is None:
            continue
        for mm in SUBKEG_RE.finditer(ln):
            if mm.start() >= batas:
                k = mm.group(0)
                ket = KET_RE.search(ln)
                if k not in sub or (ket and not sub[k]):
                    sub[k] = ket.group(1).strip() if ket else sub.get(k, "")

    def akun(judul, sampai):
        out = []
        for ln in bagian(teks, judul, sampai).splitlines():
            mm = AKUN_RE.match(ln)
            if mm:
                out.append((kode_sipd(mm.group(1)), mm.group(1)))
        return out

    return {"nama": nama, "berkas": os.path.basename(path), "sub_kegiatan": sub,
            "sumber_dana": akun("b. Sumber Dana", "c. Rekening Pendapatan"),
            "rekening": akun("d. Rekening Belanja", None)}


def norm(t):
    return " ".join(re.sub(r"[^a-z0-9]+", " ", t.lower()).split())


def induk_ditandai(conn, kode_daun, nama):
    """Induk sumber dana yang seluruh kode aktif di bawahnya ada di kode_daun. Level rincian objek ke atas
    hanya bila uraiannya sama dengan nama penandaan: 2.1.01.19 "PBJT" mencakup PBJT lain, bukan hanya
    tenaga listrik, walau master sumber dana baru memuat PBJT-Tenaga Listrik."""
    daun = set(kode_daun)
    out = set()
    for k in daun:
        s = k.split(".")
        for n in range(len(s) - 1, 2, -1):
            induk = ".".join(s[:n])
            r = conn.execute("SELECT uraian FROM master_sumber_pendanaan WHERE kode = %s", (induk,)).fetchone()
            anak = {x["kode"] for x in conn.execute(
                "SELECT kode FROM master_sumber_pendanaan WHERE kode LIKE %s AND level = 'kode' AND status = 'aktif'",
                (induk + ".%",)).fetchall()}
            if not r or not anak or not anak <= daun or (n < 5 and norm(r["uraian"]) not in norm(nama)):
                break
            out.add(induk)
    return sorted(out - daun)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf", nargs="*")
    ap.add_argument("--tulis", action="store_true")
    a = ap.parse_args()
    akar = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    berkas = a.pdf or sorted(glob.glob(os.path.join(akar, "docs", "Penandaan Penggunaan Hasil Penerimaan Pajak*.pdf")))
    if not berkas:
        raise SystemExit("PDF penandaan tidak ditemukan di docs/.")

    load_env()
    with psycopg.connect(require("DATABASE_URL", ""), row_factory=dict_row) as conn:
        baris, masalah = [], []
        for path in berkas:
            d = baca(path)
            if not d["sub_kegiatan"] or not d["sumber_dana"]:
                masalah.append(f"{d['berkas']}: sub kegiatan/sumber dana kosong (format PDF berubah?)")
            sub = conn.execute("SELECT kode, status FROM master_subkegiatan WHERE kode = ANY(%s)",
                               (list(d["sub_kegiatan"]),)).fetchall()
            ada = {r["kode"]: r["status"] for r in sub}
            # digit ke-6 kode sub kegiatan: 2 = kewenangan kabupaten/kota; selain itu (provinsi dsb.) tidak
            # ada di master kabupaten dan tidak dapat dipilih SKPD, cukup dihitung
            lain = 0
            for k in d["sub_kegiatan"]:
                if k.split(".")[3] != "2":
                    lain += 1
                elif k not in ada:
                    masalah.append(f"{d['nama']}: sub kegiatan {k} tidak ada di master")
                elif ada[k] != "aktif":
                    masalah.append(f"{d['nama']}: sub kegiatan {k} berstatus {ada[k]} di master")
            for jenis, tabel in (("sumber_dana", "master_sumber_pendanaan"), ("rekening", "master_rekening")):
                kode = [k for k, _ in d[jenis]]
                ada_akun = {r["kode"] for r in conn.execute(f"SELECT kode FROM {tabel} WHERE kode = ANY(%s)", (kode,)).fetchall()}
                masalah += [f"{d['nama']}: {jenis} {k} tidak ada di {tabel}" for k in kode if k not in ada_akun]
            induk = induk_ditandai(conn, [k for k, _ in d["sumber_dana"]], d["nama"])

            print(f"\n== {d['nama']}  ({d['berkas']})")
            print(f"   sumber dana : {', '.join(k for k, _ in d['sumber_dana'])}"
                  + (f"  + induk {', '.join(induk)}" if induk else ""))
            print(f"   sub kegiatan: {len(d['sub_kegiatan'])}"
                  + f" ({len(d['sub_kegiatan']) - lain} kab/kota, {lain} kewenangan lain;"
                  + f" non-TETAP: {sum(1 for v in d['sub_kegiatan'].values() if v and v != 'TETAP')})")
            if d["rekening"]:
                print(f"   rekening    : {', '.join(k for k, _ in d['rekening'])}")

            dok = f"{DOKUMEN} ({d['nama']})"
            baris += [(d["nama"], "sumber_dana", k, asli, "", dok) for k, asli in d["sumber_dana"]]
            baris += [(d["nama"], "sumber_dana", k, "", "induk", dok) for k in induk]
            baris += [(d["nama"], "sub_kegiatan", k, k, ket, dok) for k, ket in sorted(d["sub_kegiatan"].items())]
            baris += [(d["nama"], "rekening", k, asli, "", dok) for k, asli in d["rekening"]]

        if masalah:
            print("\nCatatan:")
            for m in masalah:
                print("  -", m)
        print(f"\nTotal {len(baris)} baris penandaan.")
        if not a.tulis:
            print("Pratinjau saja; jalankan dengan --tulis untuk menyimpan.")
            return
        with conn.transaction():
            conn.execute("DELETE FROM master_penandaan")
            with conn.cursor() as cur:
                cur.executemany("INSERT INTO master_penandaan (penandaan, jenis, kode, kode_dokumen, keterangan, dokumen) "
                                "VALUES (%s, %s, %s, %s, %s, %s)", baris)
        print("Tersimpan ke master_penandaan.")


if __name__ == "__main__":
    main()
