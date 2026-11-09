"""
Pengirim outbox notifikasi (tabel notifikasi_outbox) ke SIAPTUBA.

Kontrak endpoint SIAPTUBA POST /api/integrasi/verifikasi-rka/notifikasi:
body JSON {event_id, event, dikirim_at, judul, isi, url, penerima[], data{}},
header X-Signature = hex(HMAC-SHA256(body mentah, SIAPTUBA_NOTIF_SECRET)).
SIAPTUBA idempoten per (event_id, user_id), sehingga pengiriman ulang aman.
"""
import hashlib
import hmac
import json
import os
import urllib.error
import urllib.request
from datetime import datetime, timezone

from psycopg.types.json import Jsonb

MAKS_PERCOBAAN = 10
JEDA_DASAR, JEDA_MAKS = 30, 3600  # detik; dobel tiap gagal
SEWA = "2 minutes"  # baris yang sedang dikirim tidak diambil worker lain
PERMANEN = {400, 404, 422}  # payload/endpoint salah: percobaan ulang tidak menolong


def tanda_tangan(body: bytes, secret: str) -> str:
    return hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


def kirim(url, secret, row, timeout=15):
    """Kembalikan (kode_http, isi_respons)."""
    body = json.dumps({
        "event_id": str(row["id"]), "event": row["event"],
        "dikirim_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "judul": row["judul"], "isi": row["isi"], "url": row["url"],
        "penerima": row["penerima"], "data": row["data"] or {},
    }, ensure_ascii=False).encode()
    req = urllib.request.Request(url, data=body, method="POST", headers={
        "Content-Type": "application/json", "Accept": "application/json",
        "X-Signature": tanda_tangan(body, secret), "User-Agent": "verifikasi-rka-worker",
    })
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read(4000).decode(errors="replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read(4000).decode(errors="replace")


def kirim_satu(conn, url, secret):
    """Kirim satu notifikasi yang jatuh tempo; False bila tidak ada."""
    with conn.transaction():
        row = conn.execute(
            f"UPDATE notifikasi_outbox SET berikutnya_at = now() + interval '{SEWA}' WHERE id = ("
            "SELECT id FROM notifikasi_outbox WHERE status='ANTRE' AND berikutnya_at <= now() "
            "ORDER BY berikutnya_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *").fetchone()
    if row is None:
        return False
    n = row["percobaan"] + 1
    try:
        kode, isi = kirim(url, secret, row)
    except OSError as e:  # jaringan/timeout
        kode, isi = None, f"{type(e).__name__}: {e}"
    if kode is not None and 200 <= kode < 300:
        try:
            hasil = json.loads(isi)
        except ValueError:
            hasil = {"respons": isi[:500]}
        conn.execute("UPDATE notifikasi_outbox SET status='TERKIRIM', percobaan=%s, terkirim_at=now(), hasil=%s, "
                     "galat=NULL WHERE id=%s", (n, Jsonb(hasil), row["id"]))
        print(f"[worker] notifikasi {row['event']} {row['id']} terkirim: {hasil}", flush=True)
        return True
    galat = f"HTTP {kode}: {isi[:500]}" if kode else isi[:500]
    if kode in PERMANEN or n >= MAKS_PERCOBAAN:
        conn.execute("UPDATE notifikasi_outbox SET status='GAGAL', percobaan=%s, galat=%s WHERE id=%s",
                     (n, galat, row["id"]))
        print(f"[worker] notifikasi {row['id']} GAGAL setelah {n} percobaan: {galat}", flush=True)
    else:
        jeda = min(JEDA_DASAR * 2 ** (n - 1), JEDA_MAKS)
        conn.execute("UPDATE notifikasi_outbox SET percobaan=%s, galat=%s, berikutnya_at = now() + make_interval(secs => %s) "
                     "WHERE id=%s", (n, galat, jeda, row["id"]))
        print(f"[worker] notifikasi {row['id']} gagal ({galat}); dicoba lagi dalam {jeda} dtk", flush=True)
    return True


def antrekan(conn, event, pra_id, judul, isi, role, skpd_id=None, data=None):
    """Catat notifikasi ke outbox (padanan lib/notifikasi.ts untuk peristiwa dari worker)."""
    q = "SELECT siaptuba_id FROM users WHERE role=%s"
    arg = [role]
    if skpd_id is not None:
        q += " AND skpd_id=%s"
        arg.append(skpd_id)
    akun = [r["siaptuba_id"] for r in conn.execute(q, arg).fetchall()]
    penerima = [a for a in akun if a and not a.startswith("dev-")]
    base = os.environ.get("APP_URL", "").rstrip("/")
    conn.execute(
        "INSERT INTO notifikasi_outbox (event, pra_rka_id, judul, isi, url, penerima, data, status, galat) "
        "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)",
        (event, pra_id, judul, isi, f"{base}/pra-rka/{pra_id}" if base else None, Jsonb(penerima), Jsonb(data or {}),
         "ANTRE" if penerima else "DILEWATI",
         None if penerima else f"Tidak ada akun {role} bertaut SIAPTUBA ({len(akun)} akun lokal/dev)."))
