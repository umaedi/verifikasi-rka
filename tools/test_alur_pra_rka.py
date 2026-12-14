#!/usr/bin/env python3
"""
Uji alur PRA-RKA end-to-end lewat API web yang sedang berjalan (login dev):
SKPD menyusun -> pra-cek -> ajukan -> BAPPERIDA kembalikan (catatan per baris)
-> SKPD revisi & ajukan ulang -> BAPPERIDA setujui -> BPKAD setujui,
tanda tangan (Kepala SKPD saat ajukan, pemeriksa saat setujui), serta
pembatasan akses tiap peran.

Syarat: web (npm run dev) & worker berjalan, AUTH_DEV_LOGIN=true, tabel SKPD & pegawai
terisi (tools/impor_skpd_sipd.py; pegawai dummy dari salinan lama). Data uji (sub kegiatan 2.16.01.2.02.0001
Kominfo) dihapus di awal agar dapat diulang.

Pemakaian:
    .venv/bin/python tools/test_alur_pra_rka.py [--url http://localhost:3000]
"""
import argparse
import base64
import hashlib
import http.cookiejar
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import shutil
import subprocess
import tempfile
import struct
import zlib

import psycopg

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from envfile import load_env, require  # noqa: E402

SUB = "2.16.01.2.02.0001"
SUB2 = "2.16.01.2.02.0002"  # PRA-RKA kedua untuk uji hapus oleh Kepala SKPD
SKPD_KOMINFO, SKPD_DINKES = 20, 38
gagal = 0


def png_ttd():
    """PNG 240x80 berisi goresan sinus, setara keluaran SignaturePad."""
    import math
    w, h = 240, 80
    px = [[0] * w for _ in range(h)]
    for x in range(w):
        y = int(h / 2 + 25 * math.sin(x / 18))
        for dy in (-1, 0, 1):
            px[y + dy][x] = 255
    raw = b"".join(b"\0" + bytes(v for a in row for v in (15, 42, 74, a)) for row in px)

    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    png = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))
    return {"png": "data:image/png;base64," + base64.b64encode(png).decode(), "titik": 120}


TTD = png_ttd()


def cek(nama, kondisi, detail=""):
    global gagal
    print(("OK    " if kondisi else "GAGAL ") + nama + (f"  ({detail})" if detail and not kondisi else ""))
    gagal += 0 if kondisi else 1


BIDANG_UJI = "Bidang Uji (test alur)"


PAGU_BESAR = 10 ** 13  # pagu uji yang tidak membatasi


def pagu_uji(db, skpd):
    """Pagu SKPD uji, hanya bila belum ada (pagu asli BAPPERIDA tidak diubah).
    Mengembalikan True bila pagu dibuat uji ini (boleh diubah uji & dihapus di akhir)."""
    return db.execute("INSERT INTO pagu_skpd (tahun, skpd_id, nilai, catatan, updated_at) VALUES (2027, %s, %s, %s, now()) "
                      "ON CONFLICT DO NOTHING", (skpd, PAGU_BESAR, "pagu uji (test alur)")).rowcount == 1


def bidang_uji(db, skpd):
    """Bidang khusus uji di SKPD (operator wajib punya bidang); dihapus di akhir uji."""
    db.execute("INSERT INTO bidang (skpd_id, nama, urutan) VALUES (%s, %s, -1) ON CONFLICT DO NOTHING", (skpd, BIDANG_UJI))
    return db.execute("SELECT id FROM bidang WHERE skpd_id=%s AND nama=%s", (skpd, BIDANG_UJI)).fetchone()[0]


class Sesi:
    def __init__(self, base, role, skpd=None, bidang=None):
        self.base = base
        self.jar = http.cookiejar.CookieJar()
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        # tanpa bidang: route dev memakai bidang aktif pertama SKPD
        form = urllib.parse.urlencode({"role": role, "skpdId": skpd or SKPD_KOMINFO,
                                       **({"bidangId": bidang} if bidang else {})}).encode()
        self.op.open(urllib.request.Request(f"{base}/auth/dev", data=form))

    def api(self, metode, path, body=None):
        req = urllib.request.Request(f"{self.base}{path}", method=metode,
                                     data=None if body is None else json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json"})
        try:
            with self.op.open(req) as r:
                return r.status, json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"{}")

    def cookie(self):
        return next(c.value for c in self.jar if c.name == "vrka_session")

    def unggah(self, path, nama, isi):
        batas = "----vrka" + uuid.uuid4().hex
        body = (f"--{batas}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{nama}\"\r\n"
                "Content-Type: application/pdf\r\n\r\n").encode() + isi + f"\r\n--{batas}--\r\n".encode()
        req = urllib.request.Request(f"{self.base}{path}", data=body, method="POST",
                                     headers={"Content-Type": f"multipart/form-data; boundary={batas}"})
        try:
            with self.op.open(req) as r:
                return r.status, json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"{}")

    def halaman(self, path):
        try:
            with self.op.open(f"{self.base}{path}") as r:
                return r.status, r.geturl()
        except urllib.error.HTTPError as e:
            return e.code, path


def tunggu_pracek(s, pid):
    for _ in range(30):
        _, d = s.api("GET", f"/api/pra-rka/{pid}/pracek")
        if d["pracekStatus"] in ("SELESAI", "GAGAL"):
            return d
        time.sleep(1)
    raise SystemExit("Pra-cek tidak selesai dalam 30 detik; pastikan worker berjalan.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://localhost:3000")
    ap.add_argument("--siaptuba-user", help="users.id SIAPTUBA (sebaiknya tanpa token FCM) untuk uji kirim notifikasi "
                    "nyata lewat worker; butuh SIAPTUBA_NOTIF_URL/SECRET dan SIAPTUBA berjalan")
    args = ap.parse_args()
    base = args.url
    load_env()
    db = psycopg.connect(require("DATABASE_URL", ""), autocommit=True)
    db.execute("DELETE FROM pra_rka WHERE sub_kegiatan_kode IN (%s, %s) AND skpd_id IN (%s, %s)", (SUB, SUB2, SKPD_KOMINFO, SKPD_DINKES))
    nip = db.execute("SELECT nip FROM pegawai WHERE skpd_id=%s ORDER BY golongan DESC LIMIT 1", (SKPD_KOMINFO,)).fetchone()[0]

    b1, b2 = bidang_uji(db, SKPD_KOMINFO), bidang_uji(db, SKPD_DINKES)
    pagu_dibuat = [s for s in (SKPD_KOMINFO, SKPD_DINKES) if pagu_uji(db, s)]
    pagu_milik_uji = SKPD_KOMINFO in pagu_dibuat  # pagu Kominfo boleh diubah uji (bukan pagu asli BAPPERIDA)
    op, op2 = Sesi(base, "operator_skpd", SKPD_KOMINFO, b1), Sesi(base, "operator_skpd", SKPD_DINKES, b2)
    bap, bpk = Sesi(base, "verifikator_bapperida"), Sesi(base, "verifikator_bpkad")

    _, d = op.api("GET", "/api/master/sub-kegiatan?q=Penyediaan%20Gaji")
    cek("pilihan sub kegiatan: kode X.XX dikonkretkan ke bidang SKPD", any(x["kode"] == SUB and x["kodeMaster"].startswith("X.XX") for x in d["data"]))
    _, d = op2.api("GET", f"/api/master/sub-kegiatan?q={SUB}")
    cek("operator Dinkes tidak mendapat kode bidang 2.16", all(not x["kode"].startswith("2.16") for x in d["data"]))

    if pagu_milik_uji:
        db.execute("DELETE FROM pagu_skpd WHERE tahun=2027 AND skpd_id=%s", (SKPD_KOMINFO,))
        st, d = op.api("POST", "/api/pra-rka", {"subKegiatanKode": SUB})
        cek("buat PRA-RKA sebelum pagu SKPD ditetapkan ditolak (422)", st == 422 and "belum ditetapkan" in d.get("message", ""), (st, d))
        pagu_uji(db, SKPD_KOMINFO)
    else:
        print("LEWAT uji pagu belum ditetapkan: Kominfo sudah punya pagu asli")
    st, d = op.api("POST", "/api/pra-rka", {"subKegiatanKode": SUB})
    cek("buat PRA-RKA", st == 201, d)
    pid = d["id"]
    st, _ = op.api("POST", "/api/pra-rka", {"subKegiatanKode": SUB})
    cek("buat ganda ditolak (409)", st == 409)
    st, _ = op.api("POST", "/api/pra-rka", {"subKegiatanKode": "1.02.02.2.01.0001"})
    cek("sub kegiatan di luar bidang ditolak (422)", st == 422)

    _, d = op.api("GET", "/api/master/sumber-dana?q=Alokasi%20Umum")
    isian = {
        "sumberDanaKode": d["data"][0]["kode"], "lokasi": "Kab. Tulang Bawang", "waktuMulai": 1, "waktuSelesai": 12,
        "kelompokSasaran": "ASN Dinas Kominfo", "capaianTolokUkur": "Persentase Pemenuhan Layanan Penunjang",
        "capaianTarget": "100 Persen", "keluaranTarget": 30, "hasilTolokUkur": "Persentase realisasi anggaran",
        "hasilTarget": "90 Persen", "penandatanganNip": nip,
        "rincian": [
            {"rekeningKode": "5.1.01.01.001.00001", "uraian": "Belanja Gaji Pokok PNS", "koefisien": [{"volume": 1, "satuan": "Tahun"}], "harga": 2079922233, "ppnPersen": 0},
            {"rekeningKode": "5.1.01.01.002.00001", "uraian": "Belanja Tunjangan Keluarga PNS", "koefisien": [{"volume": 1, "satuan": "Tahun"}], "harga": 176843459, "ppnPersen": 0},
            {"rekeningKode": "5.1.02.02.009.00003", "kelompok": "Konsultan", "uraian": "Jasa Konsultansi Sistem Kepegawaian",
             "spesifikasi": "Jasa Konsultansi Sistem Kepegawaian", "koefisien": [{"volume": 2, "satuan": "Orang"}, {"volume": 6, "satuan": "Bulan"}],
             "harga": 7500000, "ppnPersen": 0},
        ],
    }
    st, d = op.api("PUT", f"/api/pra-rka/{pid}", isian)
    cek("simpan isian; total dihitung server", st == 200 and d["total"] == str(2079922233 + 176843459 + 2 * 6 * 7500000), d)
    st, _ = bpk.api("PUT", f"/api/pra-rka/{pid}", isian)
    cek("BPKAD tidak dapat mengubah isian (403)", st == 403)
    st, _ = op.api("POST", f"/api/pra-rka/{pid}/aksi", {"aksi": "ajukan"})
    cek("ajukan tanpa pra-cek ditolak (422)", st == 422)

    op.api("POST", f"/api/pra-rka/{pid}/pracek")
    d = tunggu_pracek(op, pid)
    rules = {(t["severity"], t["rule_id"]) for t in d["pracek"]["temuan"]}
    cek("pra-cek selesai tanpa Error", d["pracekStatus"] == "SELESAI" and d["pracek"]["jumlah"]["E"] == 0, d["pracek"])
    cek("pra-cek: VR-17 PPN 0% jasa konsultansi & VR-16 spesifikasi", {("W", "VR-17"), ("W", "VR-16")} <= rules, rules)

    def aksi(sesi, nama, **kw):
        return sesi.api("POST", f"/api/pra-rka/{pid}/aksi", {"aksi": nama, **kw})

    db.execute("UPDATE users SET bidang_id=NULL WHERE role='kepala_bidang' AND bidang_id=%s", (b1,))
    st, d = aksi(op, "ajukan")
    cek("ajukan saat bidang belum punya Kepala Bidang ditolak (422)", st == 422 and "Kepala Bidang" in d.get("message", ""), (st, d))

    # D44: operator -> Kepala Bidang -> Kepala SKPD -> BAPPERIDA -> BPKAD; operator tidak menandatangani
    kabid, kadis = Sesi(base, "kepala_bidang", SKPD_KOMINFO, b1), Sesi(base, "kepala_skpd", SKPD_KOMINFO)
    st, d = aksi(op, "ajukan")
    cek("ajukan (tanpa tanda tangan) -> menunggu Kepala Bidang, versi 1", st == 200 and d == {"status": "DIAJUKAN_KABID", "versi": 1}, d)
    cek("BAPPERIDA belum melihat PRA-RKA di tahap Kepala Bidang (404)", bap.halaman(f"/pra-rka/{pid}")[0] == 404)
    st, _ = aksi(kadis, "setujui", setuju=True)
    cek("Kepala SKPD belum berwenang di tahap Kepala Bidang (403)", st == 403)
    st, _ = aksi(op, "ajukan")
    cek("operator tidak dapat mengajukan dua kali (403)", st == 403)
    st, _ = aksi(kabid, "setujui")
    cek("Kepala Bidang setujui tanpa pernyataan tanda tangan ditolak (422)", st == 422)
    st, _ = aksi(kabid, "setujui", setuju=False)
    cek("pernyataan tanda tangan bernilai false ditolak (422)", st == 422)
    st, d = aksi(kabid, "setujui", setuju=True)
    cek("Kepala Bidang setujui -> menunggu Kepala SKPD", st == 200 and d["status"] == "DIAJUKAN_KADIS", d)
    st, _ = aksi(kabid, "setujui", setuju=True)
    cek("Kepala Bidang tidak dapat menyetujui tahap Kepala SKPD (403)", st == 403)

    # D48: Kepala SKPD dapat mengubah isian; operator tidak saat menunggu Kepala SKPD
    st, _ = op.api("PUT", f"/api/pra-rka/{pid}", isian)
    cek("operator tidak dapat mengubah saat menunggu Kepala SKPD (403)", st == 403)
    ubah = json.loads(json.dumps(isian))
    ubah["rincian"][2]["harga"] = 7000000
    st, d = kadis.api("PUT", f"/api/pra-rka/{pid}", ubah)
    cek("Kepala SKPD mengubah isian saat menunggu persetujuannya", st == 200, d)
    cek("perubahan Kepala SKPD tercatat di riwayat", db.execute(
        "SELECT count(*) FROM pra_rka_riwayat WHERE pra_rka_id=%s AND aksi='ubah'", (pid,)).fetchone()[0] == 1)
    st, d = aksi(kadis, "setujui", setuju=True)
    cek("setujui setelah diubah tanpa pra-cek ulang ditolak (422)", st == 422 and "pra-cek" in d.get("message", ""), (st, d))
    kadis.api("POST", f"/api/pra-rka/{pid}/pracek")
    tunggu_pracek(kadis, pid)
    if pagu_milik_uji:
        lain = db.execute("SELECT COALESCE(sum(total_anggaran),0) FROM pra_rka WHERE tahun=2027 AND skpd_id=%s AND id<>%s "
                          "AND sampai_pemeriksa_at IS NOT NULL", (SKPD_KOMINFO, pid)).fetchone()[0]
        db.execute("UPDATE pagu_skpd SET nilai=%s WHERE tahun=2027 AND skpd_id=%s", (int(lain) + 1000000, SKPD_KOMINFO))
        st, d = aksi(kadis, "setujui", setuju=True)
        cek("Kepala SKPD setujui melebihi pagu SKPD ditolak (422)", st == 422 and "melebihi pagu SKPD" in d.get("message", ""), (st, d))
        db.execute("UPDATE pagu_skpd SET nilai=%s WHERE tahun=2027 AND skpd_id=%s", (PAGU_BESAR, SKPD_KOMINFO))
    st, d = aksi(kadis, "setujui", setuju=True)
    cek("Kepala SKPD setujui isian yang diubah -> BAPPERIDA, versi baru 2", st == 200 and d == {"status": "DIAJUKAN_BAPPERIDA", "versi": 2}, d)
    isian = ubah
    cek("BAPPERIDA melihat PRA-RKA setelah diteruskan Kepala SKPD", bap.halaman(f"/pra-rka/{pid}")[0] == 200)

    st, _ = op.unggah(f"/api/pra-rka/{pid}/pencocokan", "sipd.pdf", b"%PDF-1.4\n%%EOF\n")
    cek("unggah cetakan SIPD sebelum disetujui BPKAD ditolak (409)", st == 409)
    st, _ = aksi(bpk, "setujui", setuju=True)
    cek("BPKAD belum berwenang di tahap BAPPERIDA (403)", st == 403)
    st, _ = aksi(bap, "kembalikan")
    cek("kembalikan tanpa catatan ditolak (422)", st == 422)
    st, _ = bap.api("POST", f"/api/pra-rka/{pid}/aksi", "bukan json{")
    cek("body bukan JSON -> 400", st in (400, 422))

    rid = db.execute("SELECT id FROM pra_rka_rincian WHERE pra_rka_id=%s AND rekening_kode LIKE '5.1.02%%'", (pid,)).fetchone()[0]
    st, d = aksi(bap, "kembalikan", catatan="Konsultansi perlu justifikasi Renja.",
                 catatanBaris=[{"target": f"rincian:{rid}", "isi": "Lengkapi ruang lingkup konsultansi"}])
    cek("BAPPERIDA kembalikan dengan catatan baris -> REVISI", st == 200 and d["status"] == "REVISI", d)

    isian["rincian"][2].update(id=str(rid), spesifikasi="Analisis kebutuhan & desain sistem kepegawaian, 2 tenaga ahli, 6 bulan")
    st, _ = op.api("PUT", f"/api/pra-rka/{pid}", isian)
    ada = db.execute("SELECT count(*) FROM pra_rka_rincian WHERE id=%s", (rid,)).fetchone()[0]
    cek("revisi disimpan; id baris dipertahankan (catatan tetap tertaut)", st == 200 and ada == 1)
    op.api("POST", f"/api/pra-rka/{pid}/pracek")
    tunggu_pracek(op, pid)
    st, d = aksi(op, "ajukan")
    cek("ajukan ulang revisi -> kembali ke Kepala Bidang, versi 3", st == 200 and d == {"status": "DIAJUKAN_KABID", "versi": 3}, d)
    st, _ = kadis.api("PUT", f"/api/pra-rka/{pid}", isian)
    cek("Kepala SKPD tidak dapat mengubah saat di tahap Kepala Bidang (403)", st == 403)
    st, d = aksi(kabid, "kembalikan", catatan="Perjelas keluaran konsultansi sebelum diteruskan.")
    cek("Kepala Bidang kembalikan -> REVISI", st == 200 and d["status"] == "REVISI", d)
    st, d = aksi(op, "ajukan")
    cek("ajukan lagi -> Kepala Bidang, versi 4", st == 200 and d == {"status": "DIAJUKAN_KABID", "versi": 4}, d)
    aksi(kabid, "setujui", setuju=True)
    st, d = aksi(kadis, "setujui", setuju=True)
    cek("disetujui ulang Kepala SKPD tanpa perubahan -> BAPPERIDA (D33), versi tetap 4", st == 200 and d == {"status": "DIAJUKAN_BAPPERIDA", "versi": 4}, d)

    st, _ = aksi(bap, "setujui", catatan="Sesuai Renja 2027")
    cek("setujui tanpa tanda tangan ditolak (422)", st == 422)
    st, d = aksi(bap, "setujui", catatan="Sesuai Renja 2027", setuju=True)
    cek("BAPPERIDA setujui -> BPKAD", st == 200 and d["status"] == "DIAJUKAN_BPKAD", d)
    st, d = aksi(bpk, "setujui", setuju=True)
    cek("BPKAD setujui -> DISETUJUI", st == 200 and d["status"] == "DISETUJUI", d)
    st, _ = op.api("PUT", f"/api/pra-rka/{pid}", isian)
    cek("PRA-RKA disetujui terkunci (403)", st == 403)

    cek("halaman PRA-RKA milik SKPD lain: 404", op2.halaman(f"/pra-rka/{pid}")[0] == 404)
    cek("operator tidak dapat membuka verifikasi PDF (404)", op.halaman("/verifikasi")[0] == 404)
    for s, nama in ((op, "operator"), (kabid, "Kepala Bidang"), (kadis, "Kepala SKPD"), (bap, "BAPPERIDA"), (bpk, "BPKAD")):
        cek(f"beranda & daftar terbuka untuk {nama}", s.halaman("/")[0] == 200 and s.halaman("/pra-rka")[0] == 200)

    versi = db.execute("SELECT count(*) FROM pra_rka_versi WHERE pra_rka_id=%s", (pid,)).fetchone()[0]
    catatan = db.execute("SELECT count(*) FROM pra_rka_catatan WHERE pra_rka_id=%s", (pid,)).fetchone()[0]
    cek("snapshot 4 versi (3 pengajuan + 1 ubahan Kepala SKPD) & 1 catatan baris", versi == 4 and catatan == 1, (versi, catatan))
    ttd = db.execute("SELECT id, tahap, versi, jabatan, gambar_sha256, snapshot_sha256 FROM pra_rka_tanda_tangan "
                     "WHERE pra_rka_id=%s ORDER BY created_at", (pid,)).fetchall()
    cek("6 tanda tangan: Kepala Bidang v1, Kepala SKPD v2 (isian diubah), lalu Kepala Bidang, Kepala SKPD, BAPPERIDA, BPKAD v4",
        [(t[1], t[2]) for t in ttd] == [("KEPALA_BIDANG", 1), ("KEPALA_SKPD", 2), ("KEPALA_BIDANG", 4), ("KEPALA_SKPD", 4),
                                        ("BAPPERIDA", 4), ("BPKAD", 4)], ttd)
    cek("tanda tangan Kepala SKPD atas nama akun Kepala SKPD", ttd and ttd[1][3] == "Kepala SKPD", ttd and ttd[1][3])
    # D56: tanda tangan berupa QR tautan verifikasi /v/<id>, dibuat server
    gambar = db.execute("SELECT id, gambar, gambar_sha256 FROM pra_rka_tanda_tangan WHERE pra_rka_id=%s", (pid,)).fetchall()
    cek("tanda tangan QR: PNG dengan SHA-256 sesuai dan unik per penanda tangan",
        all(bytes(g[1])[:8] == b"\x89PNG\r\n\x1a\n" and hashlib.sha256(bytes(g[1])).hexdigest() == g[2] for g in gambar)
        and len({g[2] for g in gambar}) == len(gambar))
    with bpk.op.open(f"{base}/v/{ttd[-1][0]}") as r:
        cek("halaman verifikasi QR: tanda tangan sah", r.status == 200 and "Tanda tangan sah" in r.read().decode())
    cek("Kepala SKPD v2 mengikat isian ubahannya (berbeda dari v1); persetujuan v4 mengikat snapshot yang sama",
        ttd[0][5] != ttd[1][5] and len({t[5] for t in ttd[2:]}) == 1)
    st, _ = bpk.halaman(f"/api/pra-rka/{pid}/tanda-tangan/{ttd[-1][0]}")
    cek("gambar tanda tangan dapat dibuka pemeriksa", st == 200)
    st, _ = op2.halaman(f"/api/pra-rka/{pid}/tanda-tangan/{ttd[-1][0]}")
    cek("gambar tanda tangan tidak dapat dibuka SKPD lain (404)", st == 404)
    cek("halaman detail beserta riwayat tanda tangan terbuka", op.halaman(f"/pra-rka/{pid}")[0] == 200
        and bpk.halaman(f"/pra-rka/{pid}")[0] == 200)
    with op.op.open(f"{base}/cetak/pra-rka/{pid}") as r:
        html = r.read().decode()
    cek("cetak RKA: penanda tangan dari tanda tangan Kepala SKPD, tabel pemeriksa memuat Kepala Bidang",
        f"/tanda-tangan/{ttd[3][0]}" in html and "Kepala Bidang" in html)
    cek("cetak RKA terbuka untuk BPKAD", bpk.halaman(f"/cetak/pra-rka/{pid}")[0] == 200)
    cek("cetak RKA milik SKPD lain: 404", op2.halaman(f"/cetak/pra-rka/{pid}")[0] == 404)
    cek("ekspor Excel PRA-RKA", bpk.halaman(f"/api/pra-rka/{pid}/ekspor")[0] == 200)
    # D55: Kepala Bidang ikut menyusun; pengajuannya langsung ke Kepala SKPD dengan tanda tangan tahap Kepala Bidang
    st, d = kabid.api("POST", "/api/pra-rka", {"subKegiatanKode": SUB2})
    cek("Kepala Bidang membuat PRA-RKA (D55)", st == 201, d)
    pidk = d.get("id")
    st, d = kabid.api("PUT", f"/api/pra-rka/{pidk}", {**isian, "rincian": [{k: v for k, v in r.items() if k != "id"} for r in isian["rincian"]]})
    cek("Kepala Bidang menyimpan isian", st == 200, d)
    tunggu_pracek(kabid, pidk)
    st, d = kabid.api("POST", f"/api/pra-rka/{pidk}/aksi", {"aksi": "ajukan"})
    cek("ajukan Kepala Bidang tanpa tanda tangan ditolak (422)", st == 422, d)
    st, d = kabid.api("POST", f"/api/pra-rka/{pidk}/aksi", {"aksi": "ajukan", "setuju": True})
    cek("ajukan Kepala Bidang langsung ke Kepala SKPD", st == 200 and d.get("status") == "DIAJUKAN_KADIS", d)
    cek("tanda tangan tahap Kepala Bidang tersimpan",
        db.execute("SELECT count(*) FROM pra_rka_tanda_tangan WHERE pra_rka_id=%s AND tahap='KEPALA_BIDANG'", (pidk,)).fetchone()[0] == 1)
    db.execute("DELETE FROM notifikasi_outbox WHERE pra_rka_id=%s", (pidk,))
    db.execute("DELETE FROM pra_rka WHERE id=%s", (pidk,))

    # D52/D55: hanya Draft yang dapat dihapus, oleh operator/Kepala Bidang di bidangnya (tanpa alasan) atau Kepala SKPD (alasan + notifikasi)
    st, d = op.api("POST", "/api/pra-rka", {"subKegiatanKode": SUB2})
    cek("buat PRA-RKA kedua (untuk uji hapus)", st == 201, d)
    st, _ = kabid.api("DELETE", f"/api/pra-rka/{d.get('id')}", {})
    cek("Kepala Bidang menghapus draft bidangnya (D55)", st == 200)
    st, d = op.api("POST", "/api/pra-rka", {"subKegiatanKode": SUB2})
    pid2 = d.get("id")
    st, _ = kadis.api("DELETE", f"/api/pra-rka/{pid2}", {"alasan": "x"})
    cek("Kepala SKPD menghapus tanpa alasan memadai ditolak (422)", st == 422)
    st, d = kadis.api("DELETE", f"/api/pra-rka/{pid2}", {"alasan": "Sub kegiatan tidak diprioritaskan tahun 2027."})
    cek("Kepala SKPD menghapus draft bidang", st == 200 and not db.execute("SELECT 1 FROM pra_rka WHERE id=%s", (pid2,)).fetchone(), d)
    cek("penghapusan tercatat di audit log & notifikasi ke operator",
        db.execute("SELECT count(*) FROM audit_logs WHERE entity='pra_rka' AND entity_id=%s AND action='hapus'", (pid2,)).fetchone()[0] == 1
        and db.execute("SELECT count(*) FROM notifikasi_outbox WHERE event='pra_rka.dihapus' AND data->>'pra_rka_id'=%s", (pid2,)).fetchone()[0] == 1)
    st, d = op.api("POST", "/api/pra-rka", {"subKegiatanKode": SUB2})
    pid3 = d.get("id")
    st, d = op.api("DELETE", f"/api/pra-rka/{pid3}", {})
    cek("operator menghapus draft miliknya tanpa alasan, tanpa notifikasi", st == 200
        and not db.execute("SELECT 1 FROM pra_rka WHERE id=%s", (pid3,)).fetchone()
        and db.execute("SELECT count(*) FROM notifikasi_outbox WHERE event='pra_rka.dihapus' AND data->>'pra_rka_id'=%s", (pid3,)).fetchone()[0] == 0, d)
    for sesi, nama in ((op, "operator"), (kadis, "Kepala SKPD")):
        st, _ = sesi.api("DELETE", f"/api/pra-rka/{pid}", {"alasan": "Uji hapus PRA-RKA yang sudah disetujui."})
        cek(f"PRA-RKA yang sudah disetujui tidak dapat dihapus {nama} (409)", st == 409)

    ev = db.execute("SELECT event, status FROM notifikasi_outbox WHERE pra_rka_id=%s ORDER BY created_at", (pid,)).fetchall()

    def urut(seq):
        """Dua pesan dari satu aksi (dicatat berurutan dalam satu transaksi) dinormalkan urutannya."""
        pasangan = ({"pra_rka.diteruskan", "pra_rka.disetujui_kadis"}, {"pra_rka.diteruskan", "pra_rka.disetujui_bapperida"})
        out, i = [], 0
        while i < len(seq):
            if i + 1 < len(seq) and {seq[i], seq[i + 1]} in pasangan:
                out += sorted(seq[i:i + 2])
                i += 2
            else:
                out.append(seq[i])
                i += 1
        return out
    cek("outbox notifikasi per peristiwa alur", urut([e[0] for e in ev]) == urut([
        "pra_rka.diajukan", "pra_rka.disetujui_kabid", "pra_rka.diteruskan", "pra_rka.disetujui_kadis", "pra_rka.dikembalikan",
        "pra_rka.diajukan", "pra_rka.dikembalikan", "pra_rka.diajukan", "pra_rka.disetujui_kabid", "pra_rka.diteruskan",
        "pra_rka.disetujui_kadis", "pra_rka.diteruskan", "pra_rka.disetujui_bapperida", "pra_rka.disetujui"]), [e[0] for e in ev])
    cek("akun dev tanpa pasangan SIAPTUBA: notifikasi DILEWATI", all(e[1] == "DILEWATI" for e in ev), ev)
    if args.siaptuba_user:
        nid = db.execute("INSERT INTO notifikasi_outbox (event, pra_rka_id, judul, isi, url, penerima, data) VALUES "
                         "('pra_rka.uji', %s, 'Uji notifikasi', 'Uji integrasi verifikasi-rka (abaikan).', NULL, %s, '{}') "
                         "RETURNING id", (pid, json.dumps([args.siaptuba_user]))).fetchone()[0]
        for _ in range(40):
            st_n, hasil = db.execute("SELECT status, hasil FROM notifikasi_outbox WHERE id=%s", (nid,)).fetchone()
            if st_n != "ANTRE":
                break
            time.sleep(0.5)
        cek("worker mengirim outbox ke SIAPTUBA (HMAC) -> TERKIRIM", st_n == "TERKIRIM" and hasil.get("dibuat") == 1, (st_n, hasil))
    # ---- pencocokan cetakan SIPD
    def tunggu_cocok(pc_id):
        for _ in range(60):
            _, d = op.api("GET", f"/api/pra-rka/{pid}/pencocokan")
            x = next(p for p in d["data"] if p["id"] == pc_id)
            if x["status"] not in ("ANTRE", "PROSES"):
                return x
            time.sleep(0.5)
        return x
    st, _ = op2.unggah(f"/api/pra-rka/{pid}/pencocokan", "sipd.pdf", b"%PDF-1.4\n%%EOF\n")
    cek("unggah SIPD oleh SKPD lain: 404", st == 404)
    st, _ = op.unggah(f"/api/pra-rka/{pid}/pencocokan", "bukan.pdf", b"bukan pdf")
    cek("unggah bukan PDF ditolak (422)", st == 422)
    st, d = op.unggah(f"/api/pra-rka/{pid}/pencocokan", "kosong.pdf", b"%PDF-1.4\n%%EOF\n")
    x = tunggu_cocok(d.get("id")) if st == 201 else {}
    cek("PDF yang bukan cetakan RKA -> GAGAL dengan pesan", x.get("status") == "GAGAL" and x.get("galat"), x)
    chrome = os.environ.get("CHROME_BIN") or ("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
                                              if sys.platform == "darwin" else shutil.which("google-chrome"))
    if chrome and os.path.exists(chrome) and shutil.which("node"):
        with tempfile.TemporaryDirectory() as tmp:
            pdf = os.path.join(tmp, "cetak.pdf")
            subprocess.run(["node", os.path.join(os.path.dirname(__file__), "cetak_pdf.mjs"),
                            f"{base}/cetak/pra-rka/{pid}", op.cookie(), pdf], check=True, timeout=90)
            with open(pdf, "rb") as f:
                st, d = op.unggah(f"/api/pra-rka/{pid}/pencocokan", "cetak-rka.pdf", f.read())
        x = tunggu_cocok(d.get("id")) if st == 201 else {}
        h = (x.get("hasil") or {}).get("ringkasan", {})
        cek("cetakan berformat SIPD (RKA murni) -> SESUAI, semua item cocok",
            x.get("status") == "SESUAI" and h.get("E") == 0 and h.get("item_cocok") == h.get("item_pra") == 3, x)
        ev = db.execute("SELECT count(*) FROM notifikasi_outbox WHERE pra_rka_id=%s AND event='pra_rka.pencocokan'",
                        (pid,)).fetchone()[0]
        cek("notifikasi hasil pencocokan tercatat di outbox", ev >= 1, ev)
    else:
        print("LEWAT pencocokan SESUAI: Chrome/node tidak tersedia (CHROME_BIN)")
    cek("halaman detail dengan kartu pencocokan terbuka", op.halaman(f"/pra-rka/{pid}")[0] == 200)

    cek("PRA-RKA uji tercatat atas bidang operator",
        db.execute("SELECT bidang_id FROM pra_rka WHERE id=%s", (pid,)).fetchone()[0] == b1)
    # bersihkan: PRA-RKA uji & bidang uji (akun dev kehilangan bidangnya; login berikutnya memilih ulang)
    db.execute("DELETE FROM pra_rka WHERE sub_kegiatan_kode IN (%s, %s) AND skpd_id IN (%s, %s)", (SUB, SUB2, SKPD_KOMINFO, SKPD_DINKES))
    db.execute("DELETE FROM bidang WHERE nama=%s AND NOT EXISTS (SELECT 1 FROM pra_rka WHERE bidang_id=bidang.id)", (BIDANG_UJI,))
    for skpd in pagu_dibuat:  # pagu bidang uji ikut terhapus bersama bidangnya (cascade)
        db.execute("DELETE FROM pagu_skpd WHERE tahun=2027 AND skpd_id=%s AND catatan=%s", (skpd, "pagu uji (test alur)"))
    print(f"\n{'SEMUA LULUS' if not gagal else f'{gagal} GAGAL'}  (PRA-RKA uji {pid} sudah dihapus)")
    sys.exit(1 if gagal else 0)


if __name__ == "__main__":
    main()
