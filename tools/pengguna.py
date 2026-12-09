#!/usr/bin/env python3
"""
Kelola akun lokal dari baris perintah, terutama untuk membuat admin pertama
(setelah itu akun dikelola admin di /admin/pengguna). Kata sandi sementara
dicetak sekali; pengguna wajib menggantinya saat pertama masuk.

    .venv/bin/python tools/pengguna.py buat --nip 198001012005011001 --nama "Nama, S.Kom." --peran admin
    .venv/bin/python tools/pengguna.py reset --nip 198001012005011001

Di server: docker exec -it verifikasi-rka-worker python tools/pengguna.py buat ...
Hash sama dengan web/src/lib/sandi.ts: scrypt$N$r$p$salt$hash (base64).
"""
import argparse
import base64
import hashlib
import os
import secrets
import sys
import unicodedata

import psycopg

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from envfile import load_env, require  # noqa: E402

N, R, P, PANJANG = 16384, 8, 1, 64
ABJAD = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"  # tanpa 0/O, 1/l/I
PERAN = ["admin", "verifikator_bapperida", "verifikator_bpkad"]  # peran tanpa SKPD; lainnya lewat web


def hash_sandi(sandi):
    if not hasattr(hashlib, "scrypt"):
        raise SystemExit("Python ini tidak punya hashlib.scrypt (dikompilasi dengan LibreSSL, mis. Python bawaan Xcode). "
                         "Jalankan di container worker atau Python dengan OpenSSL (mis. Homebrew).")
    salt = secrets.token_bytes(16)
    k = hashlib.scrypt(unicodedata.normalize("NFKC", sandi).encode(), salt=salt, n=N, r=R, p=P,
                       dklen=PANJANG, maxmem=64 * 1024 * 1024)
    return f"scrypt${N}${R}${P}${base64.b64encode(salt).decode()}${base64.b64encode(k).decode()}"


def sandi_acak(n=12):
    return "".join(secrets.choice(ABJAD) for _ in range(n))


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("buat", help="buat akun baru (peran tanpa SKPD)")
    b.add_argument("--nip", required=True)
    b.add_argument("--nama", required=True)
    b.add_argument("--jabatan")
    b.add_argument("--peran", choices=PERAN, default="admin")
    r = sub.add_parser("reset", help="buat kata sandi sementara baru & buka kunci")
    r.add_argument("--nip", required=True)
    args = ap.parse_args()

    nip = "".join(ch for ch in args.nip if ch.isdigit())
    if not 8 <= len(nip) <= 24:
        raise SystemExit("NIP harus 8–24 digit angka.")
    load_env()
    sandi = sandi_acak()
    with psycopg.connect(require("DATABASE_URL", "")) as conn:
        if args.cmd == "buat":
            if conn.execute("SELECT 1 FROM users WHERE nip = %s", (nip,)).fetchone():
                raise SystemExit(f"NIP {nip} sudah terdaftar; pakai perintah reset.")
            conn.execute(
                "INSERT INTO users (nip, nama, jabatan, role, password_hash, wajib_ganti_sandi, sandi_diubah_at) "
                "VALUES (%s, %s, %s, %s, %s, true, now())",
                (nip, args.nama, args.jabatan, args.peran, hash_sandi(sandi)))
            print(f"Akun {args.peran} dibuat untuk {args.nama} (NIP {nip}).")
        else:
            n = conn.execute(
                "UPDATE users SET password_hash = %s, wajib_ganti_sandi = true, sandi_diubah_at = now(), "
                "gagal_masuk = 0, terkunci_sampai = NULL WHERE nip = %s", (hash_sandi(sandi), nip)).rowcount
            if not n:
                raise SystemExit(f"NIP {nip} tidak terdaftar.")
            print(f"Kata sandi NIP {nip} direset; semua sesinya berakhir.")
    print(f"Kata sandi sementara: {sandi}")
    print("Berikan langsung ke pengguna; wajib diganti saat pertama masuk.")


if __name__ == "__main__":
    main()
