#!/usr/bin/env python3
"""
Siapkan skenario demo PRA-RKA (Dinas Kominfo, Bidang APTIKA, TA 2027) memakai akun asli lewat
API web, sehingga hitungan, pra-cek (worker), tanda tangan, riwayat, dan notifikasi tercatat
persis seperti dikerjakan pengguna. Data TIDAK dihapus di akhir.

  1. 2.16.03.2.02.0040  Draft, pra-cek menemukan Error & Warning (tidak dapat diajukan)
  2. 2.16.03.2.02.0042  Disetujui Kepala Bidang, dikembalikan Kepala SKPD (Perlu revisi)
  3. 2.16.03.2.02.0041  Dikembalikan BAPPERIDA sekali, diperbaiki, Disetujui BPKAD,
                        lalu cetakan SIPD dicocokkan (SESUAI)
  4. 2.16.03.2.02.0043  Menunggu pemeriksaan BPKAD
  5. 2.16.03.2.02.0044  Menunggu pemeriksaan BAPPERIDA

  .venv/bin/python tools/demo_skenario.py --sandi berkas.tsv [--url https://…] [--hapus-semua]

--sandi: berkas "NIP<TAB>kata sandi" per baris untuk operator, Kepala Bidang, Kepala SKPD,
verifikator BAPPERIDA, dan verifikator BPKAD (jangan disimpan di repo).
--hapus-semua: hapus SEMUA PRA-RKA (semua SKPD) beserta riwayat/notifikasinya sebelum mulai.
Cetakan SIPD skenario 3 dibuat dari halaman cetak lewat tools/cetak_pdf.mjs (butuh Chrome & node).
"""
import argparse
import base64
import io
import json
import math
import os
import random
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import http.cookiejar
import uuid

import psycopg
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from envfile import load_env, require  # noqa: E402

SKPD = 20  # Dinas Komunikasi dan Informatika
NIP = {
    "operator": "198012012008011013",   # HENDRAYANI (Bidang APTIKA)
    "kabid": "197711151998031002",      # TOIFUR PUTRA (Kepala Bidang APTIKA)
    "kadis": "197309082000031003",      # NANAN WISNAGA (Kepala Dinas Kominfo)
    "bapperida": "199411052020121011",  # AFIF NUR MUHAMMAD
    "bpkad": "198710292011011005",      # FACHRUL REZA ADUNG (Kabid Anggaran BPKAD)
}
KEPALA = NIP["kadis"]


def item(rek, kelompok, uraian, spesifikasi, koef, harga, ppn=0):
    return {"rekeningKode": rek, "kelompok": kelompok, "subKelompok": None, "uraian": uraian,
            "spesifikasi": spesifikasi, "koefisien": [{"volume": v, "satuan": s} for v, s in koef],
            "harga": harga, "ppnPersen": ppn}


def isian(**kw):
    dasar = {"sumberDanaKode": "1.2.01.08", "lokasi": "Kab. Tulang Bawang, Semua Kecamatan",
             "waktuMulai": 1, "waktuSelesai": 12, "penandatanganNip": KEPALA, "keterangan": None}
    return {**dasar, **kw}


# --- 1. bermasalah: sama dengan tools/demo_pra_rka.py (nomor kesalahan = docs/demo-pra-rka.md)
INTERNET, JARINGAN, BAHAN, PELIHARA = "Layanan Internet Perangkat Daerah", "Perangkat Jaringan", "Bahan Jaringan", "Pemeliharaan Jaringan"
S1 = ("2.16.03.2.02.0040", isian(
    sumberDanaKode=None, lokasi="", penandatanganNip=None,
    kelompokSasaran="Perangkat Daerah dan UPTD Kab. Tulang Bawang", alokasiSebelum=412500000, alokasiBerikut=450000000,
    capaianTolokUkur="Persentase perangkat daerah yang terhubung jaringan internet pemerintah", capaianTarget="100 pesen",
    keluaranTarget=None,
    hasilTolokUkur="Persentase layanan pemerintahan berbasis elektronik yang berjalan tanpa gangguan jaringan", hasilTarget="90",
    rincian=[
        item("5.1.02.02.001.00078", INTERNET, "Layanan internet dedicated 50 Mbps", "Fiber optik, simetris 1:1, SLA 99,5%", [(45, "Titik"), (12, "Bulan")], 1250000),
        item("5.1.02.01.004.00410", JARINGAN, "Router", "MikroTik CCR2004-1G-12S+2XS", [(2, "Unit")], 12750000),
        item("5.1.02.01.004.00410", JARINGAN, "Router", "MikroTik CCR2004-1G-12S+2XS", [(2, "Unit")], 12750000),
        item("5.1.02.01.001.00029", BAHAN, "Kabel UTP Cat6", "Belden, 305 meter/roll", [(6, "1850000")], 1850000),
        item("5.1.02.01.001.00029", BAHAN, "Konektor RJ45 Cat6", "AMP, isi 100 pcs/box", [(4, "Box")], 0),
        item("5.1.02.03.002.00410", PELIHARA, "Jasa pemeliharan jaringan LAN perangkat daerah", None, [(12, "Bulan")], 4500000),
        item("5.1.02.02.015.00002", "Lisensi", "Langganan ChatGPT Plus untuk helpdesk jaringan", "Akun berbayar 1 pengguna", [(12, "Bulan")], 350000),
    ]))

# --- 2. dikembalikan Kepala SKPD
S2 = ("2.16.03.2.02.0042", isian(
    kelompokSasaran="Pengelola aplikasi perangkat daerah", alokasiSebelum=85000000, alokasiBerikut=95000000,
    capaianTolokUkur="Persentase layanan publik berbasis elektronik yang terintegrasi", capaianTarget="60 Persen",
    keluaranTarget=6,
    hasilTolokUkur="Persentase aplikasi perangkat daerah yang terdaftar dan terintegrasi", hasilTarget="70 Persen",
    rincian=[
        item("5.1.02.02.001.00003", "Bimbingan Teknis Pengelola Aplikasi", "Honorarium narasumber bimtek integrasi aplikasi",
             "Narasumber dari Kementerian Kominfo", [(2, "Orang"), (3, "Kegiatan")], 1700000),
        item("5.1.02.01.001.00052", "Bimbingan Teknis Pengelola Aplikasi", "Makan dan minum peserta bimtek",
             "Nasi kotak dan snack", [(40, "Orang"), (3, "Kegiatan")], 65000),
        item("5.1.02.02.001.00029", "Integrasi Layanan", "Tenaga ahli integrasi aplikasi dan interoperabilitas data",
             "S1 Teknik Informatika, pengalaman minimal 5 tahun", [(1, "Orang"), (6, "Bulan")], 9500000),
        item("5.1.02.04.001.00001", "Koordinasi", "Perjalanan dinas koordinasi SPBE ke Provinsi Lampung",
             "Transport, uang harian, dan penginapan", [(2, "Orang"), (3, "Kali")], 3500000),
    ]))

# --- 3. disetujui penuh (versi 1 dikembalikan BAPPERIDA karena target keluaran)
S3_RINCIAN = [
    item("5.1.02.02.001.00003", "Rapat Koordinasi Tim SPBE", "Honorarium narasumber evaluasi SPBE",
         "Narasumber asesor SPBE", [(2, "Orang"), (2, "Kegiatan")], 1700000),
    item("5.1.02.01.001.00052", "Rapat Koordinasi Tim SPBE", "Makan dan minum rapat koordinasi tim SPBE",
         "Nasi kotak dan snack", [(30, "Orang"), (6, "Kali")], 65000),
    item("5.1.02.01.001.00024", "Penyusunan Dokumen", "Alat tulis kantor penyusunan dokumen SPBE",
         "Paket ATK kegiatan", [(4, "Paket")], 1250000),
    item("5.1.02.01.001.00026", "Penyusunan Dokumen", "Penggandaan dan penjilidan dokumen arsitektur SPBE",
         "Cetak warna, jilid hard cover", [(4, "Dokumen"), (25, "Eksemplar")], 85000),
    item("5.1.02.04.001.00001", "Koordinasi", "Perjalanan dinas asistensi evaluasi SPBE ke Kementerian PANRB",
         "Transport, uang harian, dan penginapan", [(2, "Orang"), (2, "Kali")], 7500000),
]
S3 = ("2.16.03.2.02.0041", isian(
    kelompokSasaran="Perangkat Daerah Kab. Tulang Bawang", alokasiSebelum=55000000, alokasiBerikut=60000000,
    capaianTolokUkur="Indeks SPBE Kabupaten Tulang Bawang", capaianTarget="2,8 Indeks",
    keluaranTarget=2,
    hasilTolokUkur="Persentase domain SPBE yang dievaluasi", hasilTarget="100 Persen",
    rincian=S3_RINCIAN))
S3_PERBAIKAN = {"keluaranTarget": 4}  # sesuai catatan BAPPERIDA (Renja: 4 dokumen)

# --- 4. menunggu BPKAD
S4 = ("2.16.03.2.02.0043", isian(
    kelompokSasaran="Perangkat Daerah dan Kecamatan", alokasiSebelum=420000000, alokasiBerikut=450000000,
    capaianTolokUkur="Persentase perangkat daerah yang terhubung jaringan intra pemerintah", capaianTarget="85 Persen",
    keluaranTarget=30,
    hasilTolokUkur="Ketersediaan jaringan intra pemerintah (uptime)", hasilTarget="99 Persen",
    rincian=[
        item("5.1.02.02.001.00078", "Jaringan Intra Pemerintah", "Sewa jaringan intra (VPN/MPLS) kantor perangkat daerah",
             "Bandwidth 20 Mbps per titik, SLA 99,5%", [(30, "Titik"), (12, "Bulan")], 950000, 11),
        item("5.2.02.10.002.00004", "Perangkat Jaringan", "Switch managed 24 port",
             "Layer 2+, 24x 1GbE, 4x SFP+", [(6, "Unit")], 8750000),
        item("5.1.02.03.002.00410", "Pemeliharaan", "Jasa pemeliharaan perangkat jaringan intra",
             "Pemeliharaan rutin dan penanganan gangguan, respons 1x24 jam", [(12, "Bulan")], 3500000, 11),
        item("5.1.02.01.001.00029", "Bahan Jaringan", "Kabel fiber optik dropcore", "1 core, 1000 meter/roll", [(10, "Roll")], 1450000),
    ]))

# --- 5. menunggu BAPPERIDA
S5 = ("2.16.03.2.02.0044", isian(
    kelompokSasaran="Perangkat Daerah Kab. Tulang Bawang", alokasiSebelum=250000000, alokasiBerikut=275000000,
    capaianTolokUkur="Persentase aplikasi perangkat daerah yang ditempatkan di pusat data", capaianTarget="70 Persen",
    keluaranTarget=12,
    hasilTolokUkur="Ketersediaan layanan pusat data (uptime)", hasilTarget="99 Persen",
    rincian=[
        item("5.1.02.02.004.00404", "Pusat Data", "Sewa colocation server di pusat data",
             "1 rak 42U, listrik 4 kVA, bandwidth 100 Mbps", [(12, "Bulan")], 14500000, 11),
        item("5.2.05.08.001.00005", "Perangkat Lunak", "Lisensi perangkat lunak virtualisasi server",
             "Lisensi 2 host, dukungan 1 tahun", [(1, "Paket")], 68000000),
        item("5.1.02.02.001.00029", "Pengelolaan Pusat Data", "Tenaga ahli administrator server",
             "S1 Teknik Informatika, sertifikasi administrator sistem", [(1, "Orang"), (12, "Bulan")], 8500000),
    ]))


def tanda_tangan(nama: str) -> dict:
    """PNG tanda tangan bergaya goresan tangan (berbeda per penandatangan), seperti dari kanvas."""
    rnd = random.Random(nama)
    w, h = 420, 150
    img = Image.new("RGBA", (w, h), (255, 255, 255, 0))
    d = ImageDraw.Draw(img)
    titik = []
    x, y = 30, h * 0.62
    for i in range(220):
        x += rnd.uniform(1.1, 1.9)
        y = h * 0.55 + math.sin(i / rnd.uniform(4, 7)) * rnd.uniform(18, 34) + math.cos(i / 3.1) * 6
        titik.append((x, y))
    d.line(titik, fill=(20, 33, 85, 255), width=3, joint="curve")
    awal = (titik[-1][0] - 120, h * 0.78)
    d.line([awal, (titik[-1][0] + 10, h * 0.72)], fill=(20, 33, 85, 255), width=3)  # garis bawah
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return {"png": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode(), "titik": len(titik) + 2}


class Sesi:
    def __init__(self, base, nip, sandi):
        self.base, self.jar = base, http.cookiejar.CookieJar()
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        r = self.op.open(urllib.request.Request(f"{base}/auth/masuk", data=urllib.parse.urlencode({"nip": nip, "sandi": sandi}).encode()))
        if not any(c.name == "vrka_session" for c in self.jar) or "/login" in r.geturl():
            raise SystemExit(f"Login NIP {nip} gagal; periksa kata sandi.")
        if "/akun/sandi" in r.geturl():
            raise SystemExit(f"NIP {nip} wajib ganti sandi dulu.")

    def cookie(self):
        return next(c.value for c in self.jar if c.name == "vrka_session")

    def _buka(self, req):
        try:
            with self.op.open(req, timeout=60) as r:
                return r.status, json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"{}")

    def api(self, metode, path, body=None):
        return self._buka(urllib.request.Request(f"{self.base}{path}", method=metode,
                          data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}))

    def unggah(self, path, nama, isi):
        b = "----vrka" + uuid.uuid4().hex
        body = (f"--{b}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{nama}\"\r\nContent-Type: application/pdf\r\n\r\n").encode() + isi + f"\r\n--{b}--\r\n".encode()
        return self._buka(urllib.request.Request(f"{self.base}{path}", data=body, method="POST",
                          headers={"Content-Type": f"multipart/form-data; boundary={b}"}))


def harus(st, d, apa, kode=200):
    if st != kode:
        raise SystemExit(f"Gagal {apa}: HTTP {st} {d}")
    return d


def pracek(op, pid, boleh_error=False):
    harus(*op.api("POST", f"/api/pra-rka/{pid}/pracek"), "menjalankan pra-cek")
    for _ in range(120):
        _, d = op.api("GET", f"/api/pra-rka/{pid}/pracek")
        if d.get("pracekStatus") in ("SELESAI", "GAGAL"):
            break
        time.sleep(1)
    pc = d.get("pracek") or {}
    j = pc.get("jumlah", {})
    print(f"    pra-cek {d.get('pracekStatus')}: {j.get('E')} Error, {j.get('W')} Warning, {j.get('I')} Info")
    if not boleh_error and (d.get("pracekStatus") != "SELESAI" or j.get("E")):
        for t in pc.get("temuan", []):
            if t["severity"] == "E":
                print(f"      E {t['rule_id']} {t['pesan']} [{t.get('baris')}]")
        raise SystemExit("Pra-cek menemukan Error pada skenario yang harus bersih.")
    return pc


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="https://maduaro.tulangbawangkab.go.id")
    ap.add_argument("--sandi", required=True)
    ap.add_argument("--hapus-semua", action="store_true")
    args = ap.parse_args()
    base = args.url.rstrip("/")
    load_env()
    db = psycopg.connect(require("DATABASE_URL", ""), autocommit=True)
    sandi = dict(l.strip().split("\t", 1) for l in open(args.sandi) if l.strip())

    if args.hapus_semua:
        n_out = db.execute("DELETE FROM notifikasi_outbox WHERE pra_rka_id IS NOT NULL").rowcount
        n = db.execute("DELETE FROM pra_rka").rowcount
        print(f"Dihapus: {n} PRA-RKA (beserta rincian, riwayat, versi, catatan, tanda tangan, pencocokan) dan {n_out} notifikasi.")

    s = {k: Sesi(base, nip, sandi[nip]) for k, nip in NIP.items()}
    op, kabid, kadis, bap, bpk = s["operator"], s["kabid"], s["kadis"], s["bapperida"], s["bpkad"]
    ttd = {k: tanda_tangan(k) for k in NIP}

    def buat(sub, data):
        st, d = op.api("POST", "/api/pra-rka", {"subKegiatanKode": sub})
        pid = harus(st, d, f"membuat PRA-RKA {sub}", 201)["id"]
        harus(*op.api("PUT", f"/api/pra-rka/{pid}", data), f"menyimpan isian {sub}")
        return pid

    def aksi(sesi, pid, nama, harap, **kw):
        if nama == "setujui":
            kw.setdefault("tandaTangan", ttd[next(k for k, v in s.items() if v is sesi)])
        d = harus(*sesi.api("POST", f"/api/pra-rka/{pid}/aksi", {"aksi": nama, **kw}), f"{nama} {pid}")
        if d.get("status") != harap:
            raise SystemExit(f"{nama}: status {d.get('status')}, diharapkan {harap}")
        print(f"    {nama} -> {harap}")

    def rincian_id(pid, uraian):
        return db.execute("SELECT id FROM pra_rka_rincian WHERE pra_rka_id=%s AND uraian=%s", (pid, uraian)).fetchone()[0]

    hasil = {}
    print("1. Draft dengan Error & Warning pra-cek")
    p1 = buat(*S1)
    pracek(op, p1, boleh_error=True)
    hasil["1 Draft, pra-cek bermasalah"] = p1

    print("2. Dikembalikan Kepala SKPD")
    p2 = buat(*S2)
    pracek(op, p2)
    aksi(op, p2, "ajukan", "DIAJUKAN_KABID")
    aksi(kabid, p2, "setujui", "DIAJUKAN_KADIS", catatan="Sudah sesuai rencana kerja bidang.")
    aksi(kadis, p2, "kembalikan", "REVISI",
         catatan="Mohon diperbaiki sebelum diteruskan ke BAPPERIDA: target keluaran dan honorarium narasumber.",
         catatanBaris=[
             {"target": "indikator", "isi": "Target keluaran 6 layanan terlalu rendah; Renstra Dinas menargetkan 10 layanan terintegrasi tahun 2027."},
             {"target": f"rincian:{rincian_id(p2, 'Honorarium narasumber bimtek integrasi aplikasi')}",
              "isi": "Honorarium narasumber melebihi Standar Biaya Umum Kabupaten 2027 (maks. Rp1.400.000/OJ). Sesuaikan."},
         ])
    hasil["2 Perlu revisi (dikembalikan Kepala SKPD)"] = p2

    print("3. Disetujui penuh, satu kali dikembalikan BAPPERIDA, dicocokkan dengan cetakan SIPD")
    sub3, data3 = S3
    p3 = buat(sub3, data3)
    pracek(op, p3)
    aksi(op, p3, "ajukan", "DIAJUKAN_KABID")
    aksi(kabid, p3, "setujui", "DIAJUKAN_KADIS")
    aksi(kadis, p3, "setujui", "DIAJUKAN_BAPPERIDA")
    aksi(bap, p3, "kembalikan", "REVISI", catatan="Target keluaran belum sesuai Renja Perangkat Daerah 2027.",
         catatanBaris=[{"target": "indikator", "isi": "Renja 2027 menetapkan 4 dokumen (arsitektur, peta rencana, evaluasi, dan laporan SPBE)."}])
    harus(*op.api("PUT", f"/api/pra-rka/{p3}", {**data3, **S3_PERBAIKAN}), "memperbaiki isian skenario 3")
    pracek(op, p3)
    aksi(op, p3, "ajukan", "DIAJUKAN_KABID")
    aksi(kabid, p3, "setujui", "DIAJUKAN_KADIS", catatan="Perbaikan target sudah sesuai Renja.")
    aksi(kadis, p3, "setujui", "DIAJUKAN_BAPPERIDA")
    aksi(bap, p3, "setujui", "DIAJUKAN_BPKAD", catatan="Sesuai Renja Perangkat Daerah 2027.")
    aksi(bpk, p3, "setujui", "DISETUJUI", catatan="Sesuai pagu dan kode rekening Kepmendagri.")
    with tempfile.TemporaryDirectory() as tmp:
        pdf = os.path.join(tmp, "cetak.pdf")
        subprocess.run(["node", os.path.join(os.path.dirname(__file__), "cetak_pdf.mjs"), f"{base}/cetak/pra-rka/{p3}", op.cookie(), pdf],
                       check=True, timeout=120)
        st, d = op.unggah(f"/api/pra-rka/{p3}/pencocokan", f"RKA-SIPD-{sub3}.pdf", open(pdf, "rb").read())
    harus(st, d, "mengunggah cetakan SIPD", 201)
    for _ in range(120):
        _, dd = op.api("GET", f"/api/pra-rka/{p3}/pencocokan")
        x = next((p for p in dd.get("data", []) if p["id"] == d["id"]), {})
        if x.get("status") not in ("ANTRE", "PROSES"):
            break
        time.sleep(1)
    print(f"    pencocokan cetakan SIPD: {x.get('status')} {x.get('galat') or ''}")
    hasil["3 Disetujui + pencocokan SIPD"] = p3

    print("4. Menunggu pemeriksaan BPKAD")
    p4 = buat(*S4)
    pracek(op, p4)
    aksi(op, p4, "ajukan", "DIAJUKAN_KABID")
    aksi(kabid, p4, "setujui", "DIAJUKAN_KADIS")
    aksi(kadis, p4, "setujui", "DIAJUKAN_BAPPERIDA")
    aksi(bap, p4, "setujui", "DIAJUKAN_BPKAD", catatan="Sesuai Renja Perangkat Daerah 2027.")
    hasil["4 Menunggu BPKAD"] = p4

    print("5. Menunggu pemeriksaan BAPPERIDA")
    p5 = buat(*S5)
    pracek(op, p5)
    aksi(op, p5, "ajukan", "DIAJUKAN_KABID")
    aksi(kabid, p5, "setujui", "DIAJUKAN_KADIS")
    aksi(kadis, p5, "setujui", "DIAJUKAN_BAPPERIDA")
    hasil["5 Menunggu BAPPERIDA"] = p5

    print("\nSkenario siap:")
    for k, pid in hasil.items():
        st, tot = db.execute("SELECT status, total_anggaran FROM pra_rka WHERE id=%s", (pid,)).fetchone()
        print(f"  {k:<42} {st:<20} Rp{f'{tot:,}'.replace(',', '.'):>15}  {base}/pra-rka/{pid}")


if __name__ == "__main__":
    main()
