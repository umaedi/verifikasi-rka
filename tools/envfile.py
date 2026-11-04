"""Muat .env di root repo (dipakai bersama web, worker, dan tools)."""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_env():
    path = os.path.join(ROOT, ".env")
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"'))


def require(name, hint):
    val = os.environ.get(name)
    if not val:
        raise SystemExit(f"{name} belum diisi di .env (root repo verifikasi-rka). {hint}")
    return val
