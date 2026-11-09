#!/usr/bin/env python3
"""
Salin data SKPD (bpkad_skpds) dan pegawai (profiles) dari SIAPTUBA ke database
aplikasi (tabel skpd, pegawai). SIAPTUBA hanya dibaca.

Selama pengembangan, data SIAPTUBA lokal belum lengkap: kode_skpd kosong dan
profiles belum berisi data. Dengan --dummy, kekosongan itu diisi data dummy
berformat seperti data asli (kode SKPD format SIPD, NIP 18 digit, nama bergelar,
pangkat/golongan) dan ditandai kode_dummy / dummy = true. Tanpa --dummy, kekosongan
membuat skrip berhenti dengan pesan yang jelas.

Pemakaian:
    .venv/bin/python tools/sinkron_siaptuba.py            # data asli saja
    .venv/bin/python tools/sinkron_siaptuba.py --dummy    # isi kekosongan dengan dummy
"""
import argparse
import difflib
import os
import random
import re
import sqlite3
import sys
import urllib.parse
from datetime import date, datetime, timezone

import psycopg
import pymysql

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from envfile import ROOT, load_env, require  # noqa: E402

LAMPIRAN_DB = os.path.join(ROOT, "data", "master", "lampiran.sqlite")

PANGKAT = {  # golongan -> pangkat (PP 99/2000)
    "IV/c": "Pembina Utama Muda", "IV/b": "Pembina Tingkat I", "IV/a": "Pembina",
    "III/d": "Penata Tingkat I", "III/c": "Penata", "III/b": "Penata Muda Tingkat I",
    "III/a": "Penata Muda", "II/c": "Pengatur",
}
NAMA_DEPAN = ["Ahmad", "Budi", "Dedi", "Eko", "Fitri", "Hendra", "Indah", "Joko", "Kurniawan", "Lestari",
              "Muhammad", "Nur", "Rina", "Sri", "Taufik", "Wahyu", "Yuli", "Agus", "Dewi", "Rahmat",
              "Siti", "Andi", "Novita", "Bambang", "Ratna", "Hadi", "Yusuf", "Mega", "Arif", "Lina"]
NAMA_BELAKANG = ["Saputra", "Susanto", "Wijaya", "Hidayat", "Pratama", "Lestari", "Setiawan", "Rahayu",
                 "Kurniawati", "Gunawan", "Hartono", "Nugroho", "Permata", "Wibowo", "Santoso", "Utami",
                 "Maulana", "Siregar", "Fadillah", "Anggraini"]
GELAR = ["S.E.", "S.Sos.", "S.Kom.", "S.H.", "S.T.", "S.IP.", "S.Pd.", "S.Ak."]
GELAR_S2 = ["M.M.", "M.Si.", "M.Kom.", "M.H.", "M.T."]


def norm(t):
    return re.sub(r"[^a-z0-9]+", " ", (t or "").lower()).strip()


def mysql_conn(url):
    u = urllib.parse.urlparse(url)
    if u.scheme != "mysql":
        raise SystemExit("SIAPTUBA_DB_URL harus berformat mysql://user:pass@host:3306/siaptuba")
    return pymysql.connect(host=u.hostname, port=u.port or 3306, user=urllib.parse.unquote(u.username or ""),
                           password=urllib.parse.unquote(u.password or ""), database=u.path.lstrip("/"),
                           charset="utf8mb4", cursorclass=pymysql.cursors.DictCursor)


# ------------------------------------------------------------------ kode SKPD dummy
def segmen_sipd(kode_g):
    """Kode Lampiran G '1.2.2.14.0.0' -> format SIPD '1.02.2.14.0.00' (bidang 2 digit)."""
    s = kode_g.split(".")[:6]
    return ".".join(x if i % 2 == 0 else x.zfill(2) for i, x in enumerate(s))


def kode_dummy(skpd_list):
    """Kode format SIPD <6 segmen urusan>.<nomor SKPD>.<unit>, mis. 2.16.2.20.2.21.17.0000.
    Segmen urusan dari Lampiran G bila nama cocok; bagian Setdakab & kelurahan menjadi unit."""
    lite = sqlite3.connect(LAMPIRAN_DB)
    g = {norm(u): k for k, u in lite.execute(
        "SELECT kode, uraian FROM master_organisasi WHERE status='aktif' AND flag=''")}
    aturan = [  # (pola nama, segmen urusan) untuk unsur pendukung/penunjang yang tidak ada di Lampiran G
        (r"^sekretariat dprd", "4.02.0.00.0.00"), (r"^inspektorat", "6.01.0.00.0.00"),
        (r"^badan perencanaan", "5.01.0.00.0.00"), (r"^badan pengelola keuangan", "5.02.0.00.0.00"),
        (r"^badan pendapatan", "5.02.0.00.0.00"), (r"^badan kepegawaian", "5.03.0.00.0.00"),
        (r"^badan penanggulangan bencana", "1.05.0.00.0.00"), (r"^satuan polisi pamong praja", "1.05.0.00.0.00"),
        (r"^rsud", "1.02.0.00.0.00"), (r"^kecamatan", "7.01.0.00.0.00"),
    ]
    hasil, nomor, unit_setda, unit_kec = {}, 0, 0, 0
    setda, kec_menggala = None, None
    for s in skpd_list:
        n = norm(s["nama_skpd"])
        if n.startswith("bagian") and "setdakab" in n:
            if setda is None:
                nomor += 1
                setda = f"4.01.0.00.0.00.{nomor:02d}"
            unit_setda += 1
            hasil[s["id"]] = f"{setda}.{unit_setda:04d}"
            continue
        if n.startswith("kelurahan"):
            continue  # diberi kode setelah Kecamatan Menggala diketahui
        seg = segmen_sipd(g[n]) if n in g else next((p for pola, p in aturan if re.match(pola, n)), None)
        if seg is None:
            cocok = difflib.get_close_matches(n, list(g), n=1, cutoff=0.6)
            seg = segmen_sipd(g[cocok[0]]) if cocok else "0.00.0.00.0.00"
        nomor += 1
        hasil[s["id"]] = f"{seg}.{nomor:02d}.0000"
        if n == "kecamatan menggala":
            kec_menggala = f"{seg}.{nomor:02d}"
    for s in skpd_list:  # kelurahan di Kab. Tulang Bawang berada di Kecamatan Menggala
        if norm(s["nama_skpd"]).startswith("kelurahan"):
            if kec_menggala is None:
                raise SystemExit("Kelurahan ditemukan tetapi Kecamatan Menggala tidak ada di bpkad_skpds.")
            unit_kec += 1
            hasil[s["id"]] = f"{kec_menggala}.{unit_kec:04d}"
    return hasil


# ------------------------------------------------------------------ pegawai dummy
def nip_dummy(rng, lahir, jk, urut):
    tmt = date(lahir.year + rng.randint(23, 30), rng.choice([1, 3, 4, 12]), 1)
    return f"{lahir:%Y%m%d}{tmt:%Y%m}{jk}{urut:03d}"


def nama_dummy(rng, s2):
    nama = f"{rng.choice(NAMA_DEPAN)} {rng.choice(NAMA_BELAKANG)}"
    gelar = rng.choice(GELAR) + (f", {rng.choice(GELAR_S2)}" if s2 else "")
    return nama, f"{nama}, {gelar}"


def jabatan_dummy(nama_skpd):
    n = norm(nama_skpd)
    if n.startswith("kecamatan"):
        return [("Camat " + nama_skpd.split(" ", 1)[1], "IV/a"), ("Sekretaris Kecamatan", "III/d"),
                ("Kepala Sub Bagian Umum dan Keuangan", "III/c"), ("Bendahara Pengeluaran", "III/b")]
    if n.startswith("kelurahan"):
        return [("Lurah " + nama_skpd.split(" ", 1)[1], "III/d"), ("Sekretaris Kelurahan", "III/b"),
                ("Bendahara Pengeluaran", "III/a")]
    if n.startswith("bagian"):
        bagian = re.sub(r"\s*Setdakab\.?$", "", nama_skpd)
        return [(f"Kepala {bagian}", "IV/a"), ("Kepala Sub Bagian Tata Usaha", "III/c"),
                ("Bendahara Pengeluaran Pembantu", "III/b")]
    kepala = {"inspektorat": "Inspektur", "sekretariat dprd": "Sekretaris DPRD",
              "rsud menggala": "Direktur RSUD Menggala"}.get(n, f"Kepala {nama_skpd}")
    return [(kepala, "IV/c"), (f"Sekretaris {nama_skpd}" if not n.startswith("rsud") else "Kepala Bagian Tata Usaha", "IV/a"),
            ("Kepala Sub Bagian Perencanaan dan Keuangan", "III/d"), ("Bendahara Pengeluaran", "III/b"),
            ("Pengelola Keuangan", "III/a")]


def pegawai_dummy(skpd_list):
    rng = random.Random(2027)  # deterministik: sinkron ulang menghasilkan data yang sama
    out, nips = [], set()
    for s in skpd_list:
        for jabatan, gol in jabatan_dummy(s["nama_skpd"]):
            senior = gol.startswith("IV")
            lahir = date(rng.randint(1968, 1978) if senior else rng.randint(1980, 1996), rng.randint(1, 12),
                         rng.randint(1, 28))
            jk = rng.choice([1, 2])
            urut = 1
            while (nip := nip_dummy(rng, lahir, jk, urut)) in nips:
                urut += 1
            nips.add(nip)
            nama, lengkap = nama_dummy(rng, senior)
            out.append({"nip": nip, "nama": nama, "nama_lengkap": lengkap, "jabatan": jabatan,
                        "pangkat": PANGKAT[gol], "golongan": gol, "skpd_id": s["id"], "siaptuba_user_id": None,
                        "dummy": True})
    return out


# ------------------------------------------------------------------ utama
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dummy", action="store_true",
                    help="isi kode_skpd kosong & profiles kosong dengan data dummy berformat asli")
    args = ap.parse_args()
    load_env()
    dsn = require("DATABASE_URL", "Contoh: lihat .env.example.")
    src = mysql_conn(require("SIAPTUBA_DB_URL", "Isi dengan akses baca ke database SIAPTUBA (lihat .env.example)."))
    with src.cursor() as c:
        c.execute("SELECT id, opd_id_source, kode_skpd, nama_skpd, singkatan, status, urutan "
                  "FROM bpkad_skpds ORDER BY urutan, id")
        skpd = c.fetchall()
        c.execute("SELECT nip, nama, namalengkap, gelardepan, gelarbelakang, jabatannama, pangkat, "
                  "golruangnama, skpdnama, user_id FROM profiles")
        profiles = c.fetchall()
    src.close()
    if not skpd:
        raise SystemExit("Tabel bpkad_skpds SIAPTUBA kosong; jalankan sinkronisasi OPD di modul BPKAD SIAPTUBA dulu.")

    kosong = [s for s in skpd if not (s["kode_skpd"] or "").strip()]
    if kosong and not args.dummy:
        raise SystemExit(f"{len(kosong)} SKPD tanpa kode_skpd di SIAPTUBA. Lengkapi kode_skpd di modul BPKAD, "
                         "atau jalankan dengan --dummy selama pengembangan.")
    dummy_kode = kode_dummy(skpd) if kosong else {}

    by_nama = {norm(s["nama_skpd"]): s["id"] for s in skpd}
    pegawai = [{"nip": p["nip"], "nama": p["nama"],
                "nama_lengkap": p["namalengkap"] or " ".join(x for x in (p["gelardepan"], p["nama"], p["gelarbelakang"]) if x),
                "jabatan": p["jabatannama"], "pangkat": p["pangkat"], "golongan": p["golruangnama"],
                "skpd_id": by_nama.get(norm(p["skpdnama"])),
                "siaptuba_user_id": str(p["user_id"]) if p["user_id"] else None, "dummy": False} for p in profiles]
    if not pegawai:
        if not args.dummy:
            raise SystemExit("Tabel profiles SIAPTUBA kosong. Isi data pegawai di SIAPTUBA, "
                             "atau jalankan dengan --dummy selama pengembangan.")
        pegawai = pegawai_dummy(skpd)

    now = datetime.now(timezone.utc)
    with psycopg.connect(dsn) as conn, conn.cursor() as cur:
        for s in skpd:
            kode = (s["kode_skpd"] or "").strip() or dummy_kode[s["id"]]
            cur.execute(
                "INSERT INTO skpd (id, opd_id_source, kode, kode_dummy, nama, singkatan, status, urutan, sinkron_at) "
                "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (id) DO UPDATE SET opd_id_source=EXCLUDED.opd_id_source, "
                "kode=EXCLUDED.kode, kode_dummy=EXCLUDED.kode_dummy, nama=EXCLUDED.nama, singkatan=EXCLUDED.singkatan, "
                "status=EXCLUDED.status, urutan=EXCLUDED.urutan, sinkron_at=EXCLUDED.sinkron_at",
                (s["id"], s["opd_id_source"], kode, not (s["kode_skpd"] or "").strip(), s["nama_skpd"], s["singkatan"],
                 s["status"], s["urutan"], now))
        # pegawai disalin ulang penuh: data SIAPTUBA adalah sumber kebenaran
        cur.execute("DELETE FROM pegawai")
        with cur.copy("COPY pegawai (nip, nama, nama_lengkap, jabatan, pangkat, golongan, skpd_id, siaptuba_user_id, dummy, "
                      "sinkron_at) "
                      "FROM STDIN") as cp:
            for p in pegawai:
                cp.write_row([p["nip"], p["nama"], p["nama_lengkap"], p["jabatan"], p["pangkat"], p["golongan"],
                              p["skpd_id"], p["siaptuba_user_id"], p["dummy"], now])
    print(f"SKPD: {len(skpd)} ({len(kosong)} dengan kode dummy) | pegawai: {len(pegawai)} "
          f"({sum(p['dummy'] for p in pegawai)} dummy, {sum(1 for p in pegawai if p['skpd_id'] is None)} tanpa SKPD)")


if __name__ == "__main__":
    main()
