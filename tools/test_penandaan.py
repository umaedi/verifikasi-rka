#!/usr/bin/env python3
"""
Uji rule PND (penandaan sumber dana pajak daerah) terhadap master_penandaan di database.
Hanya membaca; isi master dari tools/impor_penandaan.py --tulis.

    .venv/bin/python tools/test_penandaan.py
"""
import os
import sys

import psycopg
from psycopg.rows import dict_row

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from envfile import load_env, require  # noqa: E402
from pra_rka_doc import cek_penandaan  # noqa: E402

JALAN = "1.03.10.2.01.0053"        # Pembangunan Jalan (daftar Opsen PKB)
UMUM = "2.16.03.2.01.0001"         # di luar semua daftar penandaan
NON_JKN = "5.1.02.01.001.00001"
JKN_PBI = "5.1.02.02.002.00002"

KASUS = [
    # (nama, sub kegiatan, sumber dana PRA-RKA, [(rekening, sumber dana rincian)], ref temuan yang diharapkan)
    ("Opsen PKB untuk jalan", JALAN, "2.1.01.20.001.00001", [(NON_JKN, None)], []),
    ("Opsen PKB level induk di luar daftar", UMUM, "2.1.01.20", [(NON_JKN, None)], ["sumberDana"]),
    ("DAU untuk sub kegiatan di daftar (satu arah)", JALAN, "1.2.01.08", [(NON_JKN, None)], []),
    ("Bagi Hasil Pajak Rokok: rekening JKN sah, lainnya tidak", UMUM, "2.2.02.01.001.00005",
     [(JKN_PBI, None), (NON_JKN, None)], ["rincian:2"]),
    ("Pajak Rokok (provinsi) di sub kegiatan kabupaten", "1.02.02.2.01.0001", "2.1.01.05", [(NON_JKN, None)], ["rincian:1"]),
    ("Sumber dana rincian PAT di luar daftar", UMUM, "1.2.01.08", [(NON_JKN, "2.1.01.12.001.00001")], ["rincian:1"]),
    ("PBJT umum (2.1.01.19) tidak ditandai", UMUM, "2.1.01.19", [(NON_JKN, None)], []),
    ("Opsen PKB tanpa rincian", UMUM, "2.1.01.20.001.00001", [], ["sumberDana"]),
]


def main():
    load_env()
    gagal = 0
    with psycopg.connect(require("DATABASE_URL", ""), row_factory=dict_row) as conn:
        if not conn.execute("SELECT 1 FROM master_penandaan LIMIT 1").fetchone():
            raise SystemExit("master_penandaan kosong; jalankan tools/impor_penandaan.py --tulis")
        for nama, sk, sd, rinci, harap in KASUS:
            r = [{"id": i, "rekening_kode": rek, "uraian": f"item {i}", "sumber_dana_kode": s}
                 for i, (rek, s) in enumerate(rinci, 1)]
            dapat = sorted(t["ref"] for t in cek_penandaan(conn, {"sub_kegiatan_kode": sk, "sumber_dana_kode": sd}, r))
            ok = dapat == sorted(harap)
            gagal += not ok
            print(("OK   " if ok else "GAGAL"), nama, "" if ok else f"(harap {harap}, dapat {dapat})")
    print(f"\n{len(KASUS) - gagal}/{len(KASUS)} lulus")
    sys.exit(1 if gagal else 0)


if __name__ == "__main__":
    main()
