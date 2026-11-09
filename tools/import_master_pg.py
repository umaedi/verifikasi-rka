#!/usr/bin/env python3
"""
Muat master hasil pipeline (data/master/master.sqlite + lampiran.sqlite) ke
PostgreSQL aplikasi. Tabel tujuan dibuat oleh migrasi Prisma (web/prisma).

Seluruh tabel master diganti dalam satu transaksi: bila satu langkah gagal,
master lama di database tetap utuh.

Pemakaian:
    .venv/bin/python tools/import_master_pg.py            # DATABASE_URL dari .env
    .venv/bin/python tools/import_master_pg.py --keterangan-rekening
        hanya memperbarui master_rekening.keterangan dari lampiran.sqlite (cepat; tabel lain
        tidak disentuh). Impor penuh lewat jaringan lambat dan mengunci tabel master selama berjalan.
"""
import hashlib
import json
import os
import sqlite3
import sys

import psycopg

from envfile import load_env, require

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MASTER_DB = os.path.join(ROOT, "data", "master", "master.sqlite")
LAMPIRAN_DB = os.path.join(ROOT, "data", "master", "lampiran.sqlite")
MANIFEST = os.path.join(ROOT, "data", "manifest", "scope.json")

# (sqlite, tabel sumber, tabel tujuan, kolom konstan tambahan)
TABLES = [
    (MASTER_DB, "master_subkegiatan", "master_subkegiatan", {}),
    (MASTER_DB, "master_hierarki", "master_hierarki", {}),
    (MASTER_DB, "subkegiatan_history", "subkegiatan_history", {}),
    (MASTER_DB, "penonaktifan", "penonaktifan", {}),
    (LAMPIRAN_DB, "master_organisasi", "master_organisasi", {}),
    (LAMPIRAN_DB, "master_sumber_pendanaan", "master_sumber_pendanaan", {}),
    (LAMPIRAN_DB, "master_rekening", "master_rekening", {}),
    (LAMPIRAN_DB, "organisasi_history", "lampiran_history", {"bagian": "G"}),
    (LAMPIRAN_DB, "sumber_pendanaan_history", "lampiran_history", {"bagian": "H"}),
    (LAMPIRAN_DB, "rekening_history", "lampiran_history", {"bagian": "J"}),
    (LAMPIRAN_DB, "penonaktifan_lampiran", "penonaktifan_lampiran", {}),
]


def sha256_files(*paths):
    h = hashlib.sha256()
    for p in paths:
        with open(p, "rb") as f:
            for chunk in iter(lambda: f.read(1 << 20), b""):
                h.update(chunk)
    return h.hexdigest()


def pg_columns(cur, table):
    cur.execute("SELECT column_name, data_type FROM information_schema.columns "
                "WHERE table_schema='public' AND table_name=%s", (table,))
    cols = dict(cur.fetchall())
    if not cols:
        raise SystemExit(f"Tabel {table} tidak ada di PostgreSQL. Jalankan migrasi dulu: "
                         "cd web && npx prisma migrate deploy")
    return cols


def coerce(value, pg_type):
    if pg_type == "text":
        return "" if value is None else str(value)
    if pg_type in ("integer", "bigint"):
        return int(value)
    if pg_type == "double precision":
        return float(value)
    raise ValueError(f"tipe kolom {pg_type} belum ditangani")


def keterangan_rekening(dsn):
    lite = sqlite3.connect(LAMPIRAN_DB)
    rows = lite.execute("SELECT kode, keterangan FROM master_rekening WHERE keterangan <> ''").fetchall()
    lite.close()
    with psycopg.connect(dsn) as conn, conn.cursor() as cur:
        cur.execute("CREATE TEMP TABLE ket (kode text PRIMARY KEY, keterangan text) ON COMMIT DROP")
        with cur.copy("COPY ket (kode, keterangan) FROM STDIN") as cp:
            for r in rows:
                cp.write_row(r)
        cur.execute("UPDATE master_rekening m SET keterangan = k.keterangan FROM ket k "
                    "WHERE m.kode = k.kode AND m.keterangan IS DISTINCT FROM k.keterangan")
        print(f"keterangan rekening: {len(rows)} di sumber, {cur.rowcount} baris diperbarui")


def main():
    load_env()
    dsn = require("DATABASE_URL", "Contoh: lihat .env.example.")
    if "--keterangan-rekening" in sys.argv[1:]:
        return keterangan_rekening(dsn)
    for p in (MASTER_DB, LAMPIRAN_DB, MANIFEST):
        if not os.path.exists(p):
            raise SystemExit(f"Berkas {p} tidak ada. Jalankan pipeline master dulu (README §Menjalankan).")

    with open(MANIFEST, encoding="utf-8") as f:
        docs = json.load(f)["documents"]

    counts = {}
    with psycopg.connect(dsn) as conn, conn.cursor() as cur:
        targets = sorted({t[2] for t in TABLES})
        cur.execute("TRUNCATE " + ", ".join(targets + ["regulations"]) + " RESTART IDENTITY")

        for d in docs:
            cur.execute("INSERT INTO regulations (id, short, nomor, judul, ditetapkan, file_name, sections) "
                        "VALUES (%s, %s, %s, %s, %s, %s, %s)",
                        (d["id"], d["short"], d["nomor"], d["judul"], d["ditetapkan"], d["file"],
                         json.dumps(d["sections"], ensure_ascii=False)))

        for db, src, dst, const in TABLES:
            pg = pg_columns(cur, dst)
            lite = sqlite3.connect(db)
            src_cols = [r[1] for r in lite.execute(f"PRAGMA table_info({src})")]
            cols = [c for c in src_cols if c in pg] + list(const)
            missing = [c for c in pg if c not in cols and c != "id"]
            if missing:
                raise SystemExit(f"{src} -> {dst}: kolom {missing} tidak ada di sumber SQLite.")
            sel = [c for c in cols if c not in const]
            n = 0
            with cur.copy(f"COPY {dst} ({', '.join(cols)}) FROM STDIN") as cp:
                for row in lite.execute(f"SELECT {', '.join(sel)} FROM {src}"):
                    vals = [coerce(v, pg[c]) for c, v in zip(sel, row)] + list(const.values())
                    cp.write_row(vals)
                    n += 1
            lite.close()
            key = f"{src}" if dst != "lampiran_history" else f"{dst}:{const['bagian']}"
            counts[key] = n
            print(f"{src:28} -> {dst:24} {n:>6} baris")

        cur.execute("INSERT INTO master_imports (source_hash, counts) VALUES (%s, %s)",
                    (sha256_files(MASTER_DB, LAMPIRAN_DB), json.dumps(counts)))
    print("selesai")


if __name__ == "__main__":
    sys.exit(main())
