#!/usr/bin/env python3
"""
Samakan tabel skpd aplikasi dengan daftar SKPD SIPD (Excel satu kolom: "<kode> <nama>",
mis. "2.16.2.20.2.21.17.0000 Dinas Komunikasi dan Informatika").

- SKPD yang namanya cocok: kode & nama diganti versi SIPD, kode_dummy=false, urutan = urutan Excel.
  ID dipertahankan agar relasi (pegawai, akun, PRA-RKA, pagu) tetap utuh.
- SKPD SIPD yang belum ada: ditambahkan.
- SKPD aplikasi yang tidak ada di SIPD (mis. Bagian Setdakab, Kelurahan = unit di bawah SKPD):
  status nonaktif (tidak dihapus; dapat diaktifkan lagi di /admin/skpd).

Bawaan hanya pratinjau; --tulis untuk menyimpan (satu transaksi).

    .venv/bin/python tools/impor_skpd_sipd.py ["data/excel/SKPD SIPD.xlsx"] [--tulis]
"""
import argparse
import json
import os
import re
import sys

import openpyxl
import psycopg

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from envfile import load_env, require  # noqa: E402

BARIS_RE = re.compile(r"^\s*(\d\.\d{2}\.\d\.\d{2}\.\d\.\d{2}\.\d{2}\.\d{4})\s+(.+?)\s*$")

# nama SIPD -> nama di aplikasi bila berbeda (singkatan/ejaan); kunci & nilai dinormalkan
ALIAS = {
    "sekretariat dewan perwakilan rakyat daerah": "sekretariat dprd",
    "dinas ketahanan pangan tanaman pangan holtikultura dan perkebunan":
        "dinas ketahanan pangan tanaman pangan hortikultura dan perkebunan",
    "badan pengelolaan keuangan dan aset daerah": "badan pengelola keuangan dan aset daerah",
}


def norm(s):
    return " ".join(re.sub(r"[^a-z0-9 ]", " ", s.lower()).split())


def baca_excel(path):
    ws = openpyxl.load_workbook(path, data_only=True).active
    out, salah = [], []
    for i, r in enumerate(ws.iter_rows(values_only=True), 1):
        sel = [c for c in r if c not in (None, "")]
        if not sel:
            continue
        m = BARIS_RE.match(str(sel[0]))
        if m:
            out.append((m.group(1), " ".join(m.group(2).split())))
        else:
            salah.append((i, sel))
    if salah:
        raise SystemExit(f"Baris tidak berformat '<kode> <nama>': {salah}")
    kode = [k for k, _ in out]
    ganda = sorted({k for k in kode if kode.count(k) > 1})
    if ganda:
        raise SystemExit(f"Kode SKPD ganda di Excel: {ganda}")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("excel", nargs="?", default="data/excel/SKPD SIPD.xlsx")
    ap.add_argument("--tulis", action="store_true", help="simpan perubahan (bawaan: pratinjau)")
    args = ap.parse_args()
    sipd = baca_excel(args.excel)
    load_env()
    with psycopg.connect(require("DATABASE_URL", "")) as conn:
        app = conn.execute("SELECT id, kode, nama, kode_dummy, status, urutan FROM skpd").fetchall()
        per_nama = {}
        for row in app:
            per_nama.setdefault(norm(row[2]), []).append(row)
        dobel = {k: v for k, v in per_nama.items() if len(v) > 1}
        if dobel:
            raise SystemExit(f"Nama SKPD ganda di aplikasi, tidak dapat dicocokkan otomatis: {list(dobel)}")

        ubah, baru, dipakai = [], [], set()
        for urutan, (kode, nama) in enumerate(sipd, 1):
            kunci = norm(nama)
            row = (per_nama.get(kunci) or per_nama.get(ALIAS.get(kunci, ""), [None]))[0]
            if row:
                dipakai.add(row[0])
                ubah.append((row, kode, nama, urutan))
            else:
                baru.append((kode, nama, urutan))
        nonaktif = [r for r in app if r[0] not in dipakai and r[4] != "nonaktif"]

        print(f"Excel: {len(sipd)} SKPD | aplikasi: {len(app)} SKPD")
        print(f"\nDIPERBARUI ({len(ubah)}):")
        for (i, k0, n0, d0, s0, _), k, n, u in ubah:
            catatan = []
            if k0 != k:
                catatan.append(f"kode {k0}{' (dummy)' if d0 else ''} -> {k}")
            if n0 != n:
                catatan.append(f"nama '{n0}' -> '{n}'")
            if s0 != "aktif":
                catatan.append("diaktifkan")
            print(f"  [{i:>3}] {n}: {'; '.join(catatan) or 'tetap'}")
        print(f"\nBARU ({len(baru)}):")
        for k, n, _ in baru:
            print(f"  {k} {n}")
        print(f"\nDINONAKTIFKAN, tidak ada di SIPD ({len(nonaktif)}):")
        for i, k, n, *_ in nonaktif:
            pakai = conn.execute("SELECT (SELECT count(*) FROM users WHERE skpd_id=%s), (SELECT count(*) FROM pra_rka WHERE skpd_id=%s), "
                                 "(SELECT count(*) FROM bidang WHERE skpd_id=%s)", (i, i, i)).fetchone()
            print(f"  [{i:>3}] {n} ({k}) — {pakai[0]} akun, {pakai[1]} PRA-RKA, {pakai[2]} bidang tetap tersimpan")

        if not args.tulis:
            print("\nPratinjau saja. Jalankan dengan --tulis untuk menyimpan.")
            return
        with conn.transaction():
            for (i, *_), k, n, u in ubah:
                conn.execute("UPDATE skpd SET kode=%s, nama=%s, kode_dummy=false, status='aktif', urutan=%s, sinkron_at=now() "
                             "WHERE id=%s", (k, n, u, i))
            for k, n, u in baru:
                conn.execute("INSERT INTO skpd (kode, nama, kode_dummy, status, urutan) VALUES (%s, %s, false, 'aktif', %s)", (k, n, u))
            for i, *_ in nonaktif:
                conn.execute("UPDATE skpd SET status='nonaktif', urutan=1000+urutan WHERE id=%s", (i,))
            conn.execute("INSERT INTO audit_logs (action, entity, entity_id, payload) VALUES ('impor_skpd_sipd', 'skpd', %s, %s)",
                         (os.path.basename(args.excel), json.dumps({"diperbarui": len(ubah), "baru": [n for _, n, _ in baru],
                                                                     "nonaktif": [n for _, _, n, *_ in nonaktif]})))
        print(f"\nTersimpan: {len(ubah)} diperbarui, {len(baru)} baru, {len(nonaktif)} dinonaktifkan.")


if __name__ == "__main__":
    main()
