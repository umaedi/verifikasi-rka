#!/usr/bin/env python3
"""
Data demo PRA-RKA untuk presentasi: Dinas Kominfo, sub kegiatan
2.16.03.2.02.0040 Penyediaan Akses Internet, TA 2027. Bahan demo: docs/demo-pra-rka.md.

  --keadaan bermasalah  (bawaan) hapus PRA-RKA demo lama lalu buat ulang dengan isian
                        yang memicu Error & Warning pra-cek
  --keadaan benar       timpa PRA-RKA demo (Draft/Perlu revisi) dengan isian yang sudah
                        diperbaiki, lalu jalankan pra-cek (harus bersih dari Error)

Isian disimpan lewat API web (login dev operator Kominfo), jadi volume, jumlah, dan total
dihitung server dan pra-cek dijalankan worker persis seperti di layar.
Syarat: web & worker berjalan, AUTH_DEV_LOGIN=true, master & SKPD sudah dimuat, Dinas Kominfo
punya bidang (menu Bidang Kepala SKPD), pagu SKPD Kominfo 2027 sudah ditetapkan BAPPERIDA (menu
Pagu SKPD), dan pagu bidang operator sudah dibagi (menu Pagu Bidang). Untuk keadaan "benar" (total
Rp840.550.000) pagu bidang minimal sebesar itu agar pra-cek bersih dari Error PAGU.

    .venv/bin/python tools/demo_pra_rka.py [--keadaan benar] [--url http://localhost:3000]
"""
import argparse
import os
import sys

import psycopg

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from envfile import load_env, require  # noqa: E402
from test_alur_pra_rka import Sesi, SKPD_KOMINFO, tunggu_pracek  # noqa: E402

SUB = "2.16.03.2.02.0040"
KEPALA = "197004151994032001"  # Kepala Dinas Kominfo (data pegawai dummy)


def item(rek, kelompok, uraian, spesifikasi, koef, harga, ppn=0):
    return {"rekeningKode": rek, "kelompok": kelompok, "subKelompok": None, "uraian": uraian,
            "spesifikasi": spesifikasi, "koefisien": [{"volume": v, "satuan": s} for v, s in koef],
            "harga": harga, "ppnPersen": ppn}


INTERNET = "Layanan Internet Perangkat Daerah"
JARINGAN = "Perangkat Jaringan"
BAHAN = "Bahan Jaringan"
PELIHARA = "Pemeliharaan Jaringan"

UMUM = {
    "waktuMulai": 1, "waktuSelesai": 12,
    "kelompokSasaran": "Perangkat Daerah dan UPTD Kab. Tulang Bawang",
    "alokasiSebelum": 412500000, "alokasiBerikut": 450000000,
    "capaianTolokUkur": "Persentase perangkat daerah yang terhubung jaringan internet pemerintah",
    "hasilTolokUkur": "Persentase layanan pemerintahan berbasis elektronik yang berjalan tanpa gangguan jaringan",
    "keterangan": "Data demo",
}

# Setiap kesalahan diberi nomor yang sama dengan tabel di docs/demo-pra-rka.md
BERMASALAH = {
    **UMUM,
    "sumberDanaKode": None,                 # [1] E  sumber pendanaan belum dipilih
    "lokasi": "",                           # [7] W  lokasi kosong
    "capaianTarget": "100 pesen",           # [8] W  salah ketik
    "keluaranTarget": None,                 # [2] E  target keluaran kosong
    "hasilTarget": "90",                    # [9] W  target tanpa satuan
    "penandatanganNip": None,               # [10] W penandatangan belum dipilih
    "rincian": [
        # [11] W PPN 0% pada jasa pihak ketiga (ISP)
        item("5.1.02.02.001.00078", INTERNET, "Layanan internet dedicated 50 Mbps",
             "Fiber optik, simetris 1:1, SLA 99,5%", [(45, "Titik"), (12, "Bulan")], 1250000),
        # [12] W router Rp12,75 juta di rekening aset non-kapitalisasi
        item("5.1.02.01.004.00410", JARINGAN, "Router", "MikroTik CCR2004-1G-12S+2XS", [(2, "Unit")], 12750000),
        # [13] W item duplikat (baris yang sama terinput dua kali)
        item("5.1.02.01.004.00410", JARINGAN, "Router", "MikroTik CCR2004-1G-12S+2XS", [(2, "Unit")], 12750000),
        # [3] E harga terketik di kolom satuan
        item("5.1.02.01.001.00029", BAHAN, "Kabel UTP Cat6", "Belden, 305 meter/roll", [(6, "1850000")], 1850000),
        # [4] E harga Rp0
        item("5.1.02.01.001.00029", BAHAN, "Konektor RJ45 Cat6", "AMP, isi 100 pcs/box", [(4, "Box")], 0),
        # [14] W salah ketik "pemeliharan"  [15] W spesifikasi kosong
        item("5.1.02.03.002.00410", PELIHARA, "Jasa pemeliharan jaringan LAN perangkat daerah", None,
             [(12, "Bulan")], 4500000),
        # [16] W uraian tidak lazim (langganan AI konsumen)  + [11] PPN 0% jasa
        item("5.1.02.02.015.00002", "Lisensi", "Langganan ChatGPT Plus untuk helpdesk jaringan",
             "Akun berbayar 1 pengguna", [(12, "Bulan")], 350000),
    ],
}

BENAR = {
    **UMUM,
    "sumberDanaKode": "1.2.01.08",                          # [1] Dana Alokasi Umum (DAU)
    "lokasi": "Kab. Tulang Bawang, Semua Kecamatan",       # [7]
    "capaianTarget": "100 Persen",                         # [8]
    "keluaranTarget": 45,                                  # [2] 45 Titik (satuan dari master)
    "hasilTarget": "90 Persen",                            # [9]
    "penandatanganNip": KEPALA,                            # [10]
    "rincian": [
        item("5.1.02.02.001.00078", INTERNET, "Layanan internet dedicated 50 Mbps",
             "Fiber optik, simetris 1:1, SLA 99,5%", [(45, "Titik"), (12, "Bulan")], 1250000, 11),  # [11]
        item("5.2.02.10.002.00004", JARINGAN, "Router", "MikroTik CCR2004-1G-12S+2XS",
             [(2, "Unit")], 12750000),                                                          # [12] modal, [13] satu baris
        item("5.1.02.01.001.00029", BAHAN, "Kabel UTP Cat6", "Belden, 305 meter/roll", [(6, "Roll")], 1850000),  # [3]
        item("5.1.02.01.001.00029", BAHAN, "Konektor RJ45 Cat6", "AMP, isi 100 pcs/box", [(4, "Box")], 175000),  # [4]
        item("5.1.02.03.002.00410", PELIHARA, "Jasa pemeliharaan jaringan LAN perangkat daerah",                 # [14]
             "Pemeliharaan rutin dan penanganan gangguan 45 titik, respons maksimal 1x24 jam",               # [15]
             [(12, "Bulan")], 4500000),
        # [16] langganan ChatGPT dihapus
    ],
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--keadaan", choices=["bermasalah", "benar"], default="bermasalah")
    ap.add_argument("--url", default="http://localhost:3000")
    args = ap.parse_args()
    load_env()
    db = psycopg.connect(require("DATABASE_URL", ""), autocommit=True)
    op = Sesi(args.url, "operator_skpd", SKPD_KOMINFO)

    row = db.execute("SELECT id, status FROM pra_rka WHERE tahun=2027 AND skpd_id=%s AND sub_kegiatan_kode=%s",
                     (SKPD_KOMINFO, SUB)).fetchone()
    if args.keadaan == "bermasalah" or row is None:
        if row:
            db.execute("DELETE FROM pra_rka WHERE id=%s", (row[0],))
            print(f"PRA-RKA demo lama {row[0]} ({row[1]}) dihapus.")
        st, d = op.api("POST", "/api/pra-rka", {"subKegiatanKode": SUB})
        if st != 201:
            raise SystemExit(f"Gagal membuat PRA-RKA demo: HTTP {st} {d}")
        pid = d["id"]
    else:
        pid, status = row
        if status not in ("DRAFT", "REVISI"):
            raise SystemExit(f"PRA-RKA demo berstatus {status}; jalankan dulu tanpa --keadaan benar untuk membuat ulang.")

    st, d = op.api("PUT", f"/api/pra-rka/{pid}", BERMASALAH if args.keadaan == "bermasalah" else BENAR)
    if st != 200:
        raise SystemExit(f"Gagal menyimpan isian: HTTP {st} {d}")
    op.api("POST", f"/api/pra-rka/{pid}/pracek")
    hasil = tunggu_pracek(op, pid)
    pc = hasil.get("pracek") or {}
    j = pc.get("jumlah", {})
    print(f"\nPRA-RKA demo ({args.keadaan}): {args.url}/pra-rka/{pid}")
    print(f"Total Rp{int(d['total']):,}".replace(",", ".") + f" | pra-cek {hasil.get('pracekStatus')}: "
          f"{j.get('E', '?')} Error, {j.get('W', '?')} Warning, {j.get('I', '?')} Info, skor {pc.get('skor', '?')}")
    for t in pc.get("temuan", []):
        print(f"  {t['severity']}  {t['rule_id']:<6} {t['pesan']}" + (f"  [{t['baris']}]" if t.get("baris") else ""))


if __name__ == "__main__":
    main()
