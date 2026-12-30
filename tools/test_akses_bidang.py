#!/usr/bin/env python3
"""
Uji hak akses akun lokal per bidang (web harus berjalan, mis. npx next dev -p 3000):
login NIP + kata sandi, PRA-RKA hanya terlihat bidang penyusun / kepala bidangnya /
kepala SKPD, BAPPERIDA tidak melihat Draft, sub kegiatan ganda antarbidang, penguncian
setelah 5 kali gagal, akun nonaktif & reset sandi memutus sesi lama.

Membuat akun NIP 99990000000000000x dan bidang "(uji otomatis)" di Dinas Kominfo, lalu
menghapusnya. Butuh Python dengan hashlib.scrypt (OpenSSL; bukan Python bawaan Xcode):
    python3 tools/test_akses_bidang.py [--url http://localhost:3000]
"""
import argparse
import http.cookiejar
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

import psycopg

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from demo_pra_rka import BENAR  # noqa: E402
from envfile import load_env, require  # noqa: E402
from pengguna import hash_sandi  # noqa: E402

SANDI = "UjiOtomatis2026"
SUB = "2.16.01.2.02.0001"
KOMINFO = 20
TAHUN = 2028  # = TAHUN_PRA_RKA di web/src/lib/tahun.ts
BIDANG = ["Bidang Uji A (uji otomatis)", "Bidang Uji B (uji otomatis)"]
ok = gagal = 0


def cek(nama, kondisi, info=""):
    global ok, gagal
    ok += bool(kondisi)
    gagal += not kondisi
    print("OK   " if kondisi else "GAGAL", nama, "" if kondisi else info)


class Sesi:
    def __init__(self, base, nip=None, sandi=SANDI, dev=None):
        self.base = base
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        url, form = (f"{base}/auth/dev", {"role": dev}) if dev else (f"{base}/auth/masuk", {"nip": nip, "sandi": sandi})
        # URL akhir setelah redirect: beranda, /akun/sandi, atau /login?error=...
        self.akhir = urllib.parse.unquote_plus(self.op.open(urllib.request.Request(url, data=urllib.parse.urlencode(form).encode())).url)

    def get(self, path):
        try:
            with self.op.open(f"{self.base}{path}") as r:
                return r.status, r.read().decode()
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode()

    def api(self, metode, path, body=None):
        req = urllib.request.Request(f"{self.base}{path}", method=metode, headers={"Content-Type": "application/json"},
                                     data=None if body is None else json.dumps(body).encode())
        try:
            with self.op.open(req) as r:
                return r.status, json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"{}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://localhost:3000")
    base = ap.parse_args().url
    load_env()
    db = psycopg.connect(require("DATABASE_URL", ""), autocommit=True)

    def bersihkan():
        db.execute("DELETE FROM pra_rka WHERE bidang_id IN (SELECT id FROM bidang WHERE nama = ANY(%s))", (BIDANG,))
        db.execute("DELETE FROM pagu_skpd WHERE tahun=%s AND catatan='pagu uji (uji akses)'", (TAHUN,))
        db.execute("DELETE FROM users WHERE nip LIKE '99990000000000000%%'")
        db.execute("DELETE FROM bidang WHERE nama = ANY(%s)", (BIDANG,))

    bersihkan()
    bid = [db.execute("INSERT INTO bidang (skpd_id, nama, urutan) VALUES (%s, %s, 99) RETURNING id", (KOMINFO, n)).fetchone()[0]
           for n in BIDANG]
    akun = {"opA": ("999900000000000002", "operator_skpd", bid[0]), "opB": ("999900000000000003", "operator_skpd", bid[1]),
            "kabidA": ("999900000000000004", "kepala_bidang", bid[0]), "kadis": ("999900000000000005", "kepala_skpd", None)}
    for k, (nip, role, b) in akun.items():
        db.execute("INSERT INTO users (nip, nama, role, skpd_id, bidang_id, password_hash) VALUES (%s, %s, %s, %s, %s, %s)",
                   (nip, f"{k} (uji otomatis)", role, KOMINFO, b, hash_sandi(SANDI)))
    db.execute("DELETE FROM pra_rka WHERE sub_kegiatan_kode=%s AND skpd_id=%s AND tahun=%s", (SUB, KOMINFO, TAHUN))

    def pagu():
        """Pagu SKPD uji, hanya bila belum ada (pagu asli BAPPERIDA tidak diubah)."""
        db.execute("INSERT INTO pagu_skpd (tahun, skpd_id, nilai, catatan, updated_at) VALUES (%s, %s, %s, 'pagu uji (uji akses)', now()) "
                   "ON CONFLICT DO NOTHING", (TAHUN, KOMINFO, 10 ** 13))
    ada_pagu = db.execute("SELECT 1 FROM pagu_skpd WHERE tahun=%s AND skpd_id=%s", (TAHUN, KOMINFO)).fetchone() is not None
    try:
        s = {k: Sesi(base, nip) for k, (nip, *_) in akun.items()}
        for k, v in s.items():
            cek(f"login {k} -> beranda", v.akhir.rstrip("/") == base, v.akhir)
        if not ada_pagu:
            st, d = s["opA"].api("POST", "/api/pra-rka", {"subKegiatanKode": SUB})
            cek("tanpa pagu SKPD: PRA-RKA belum dapat dibuat (422)", st == 422 and "belum ditetapkan" in d.get("message", ""), (st, d))
        pagu()
        st, d = s["opA"].api("POST", "/api/pra-rka", {"subKegiatanKode": SUB})
        cek("operator bidang A membuat PRA-RKA", st == 201, (st, d))
        pid = d.get("id")
        cek("PRA-RKA tercatat atas bidang A", db.execute("SELECT bidang_id FROM pra_rka WHERE id=%s", (pid,)).fetchone()[0] == bid[0])
        for k, harap in (("opA", 200), ("opB", 404), ("kabidA", 200), ("kadis", 200)):
            st, _ = s[k].get(f"/pra-rka/{pid}")
            cek(f"{k} membuka detail -> {harap}", st == harap, st)
        bap = Sesi(base, dev="verifikator_bapperida")
        st, _ = bap.get(f"/pra-rka/{pid}")
        cek("BAPPERIDA tidak melihat Draft", st == 404, st)
        for k, sesi, path, harap in (("BAPPERIDA", bap, "/pagu", 200), ("opA", s["opA"], "/pagu", 404),
                                     ("kadis", s["kadis"], "/pagu-skpd", 200), ("kabidA", s["kabidA"], "/pagu-skpd", 404),
                                     ("opA", s["opA"], "/pagu-skpd", 404),
                                     ("kadis", s["kadis"], "/bidang", 200), ("opA", s["opA"], "/bidang", 404)):
            st, _ = sesi.get(path)
            cek(f"{k} membuka {path} -> {harap}", st == harap, st)
        for k, harap in (("opA", True), ("opB", False), ("kabidA", True), ("kadis", True)):
            _, html = s[k].get("/pra-rka")
            cek(f"daftar {k} {'memuat' if harap else 'tanpa'} PRA-RKA itu", (pid in html) == harap)
        st, d = s["opB"].api("POST", "/api/pra-rka", {"subKegiatanKode": SUB})
        cek("bidang lain, sub kegiatan sama -> 409 tanpa id, menyebut bidang penyusun",
            st == 409 and "id" not in d and BIDANG[0] in d.get("message", ""), (st, d))
        st, d = s["opA"].api("POST", "/api/pra-rka", {"subKegiatanKode": SUB})
        cek("bidang yang sama -> 409 dengan id PRA-RKA-nya", st == 409 and d.get("id") == pid, (st, d))
        for k in ("opB", "kabidA"):
            st, _ = s[k].api("PUT", f"/api/pra-rka/{pid}", BENAR)
            cek(f"{k} tidak dapat mengubah isian", st in (403, 404), st)
        st, d = s["opA"].api("PUT", f"/api/pra-rka/{pid}", BENAR)
        cek("operator bidang A dapat mengubah isian", st == 200, (st, d))
        st, d = s["kadis"].api("PUT", f"/api/pra-rka/{pid}", BENAR)
        cek("Kepala SKPD dapat mengubah isian PRA-RKA bidang", st == 200, (st, d))
        # angka pagu di lingkungan SKPD hanya untuk Kepala SKPD (D48)
        for k, harap in (("opA", False), ("kabidA", False), ("kadis", True)):
            _, html = s[k].get(f"/pra-rka/{pid}")
            _, beranda = s[k].get("/")
            cek(f"{k} {'melihat' if harap else 'tidak melihat'} angka pagu", (("Pagu SKPD" in html) and ("Sudah diteruskan" in beranda)) == harap
                if harap else ("Pagu SKPD" not in html and "Sudah diteruskan" not in beranda))
        st, _ = s["kabidA"].api("POST", "/api/pra-rka", {"subKegiatanKode": "2.16.01.2.02.0002"})
        cek("kepala bidang tidak dapat membuat PRA-RKA", st == 403, st)

        for _ in range(5):
            Sesi(base, akun["opB"][0], "salah-salah-1")
        cek("terkunci setelah 5 kali gagal (sandi benar pun ditolak)", "dikunci" in Sesi(base, akun["opB"][0]).akhir)
        cek("penguncian tercatat di audit log", db.execute(
            "SELECT count(*) FROM audit_logs a JOIN users u ON u.id = a.actor_id WHERE u.nip=%s AND a.action='login_dikunci'",
            (akun["opB"][0],)).fetchone()[0] >= 1)

        db.execute("UPDATE users SET aktif=false, sandi_diubah_at=now() WHERE nip=%s", (akun["kadis"][0],))
        st, _ = s["kadis"].api("GET", f"/api/pra-rka/{pid}/pracek")
        cek("akun dinonaktifkan: sesi yang berjalan ditolak (401)", st == 401, st)
        cek("akun nonaktif tidak dapat masuk", "salah" in Sesi(base, akun["kadis"][0]).akhir)
        db.execute("UPDATE users SET sandi_diubah_at=now() + interval '2 seconds' WHERE nip=%s", (akun["kabidA"][0],))
        st, _ = s["kabidA"].api("GET", f"/api/pra-rka/{pid}/pracek")
        cek("sesi yang terbit sebelum reset sandi ditolak (401)", st == 401, st)
    finally:
        bersihkan()
    print(f"\n{'SEMUA LULUS' if not gagal else f'{gagal} GAGAL'} ({ok} cek); akun & bidang uji dihapus")
    sys.exit(1 if gagal else 0)


if __name__ == "__main__":
    main()
