#!/usr/bin/env python3
"""
Uji regresi verify_dppa.py memakai sampel DPPA Kab. Tulang Bawang.

1. Ekstraksi sampel harus menghasilkan nilai yang diketahui.
2. Temuan sampel harus sesuai ekspektasi manual (docs/ringkasan-sumber-dokumen.md §2.4).
3. Mutasi: kesalahan yang disuntikkan harus tertangkap rule yang tepat.

Pemakaian:
    python3 tools/test_verify_dppa.py          # master SQLite hasil pipeline
    .venv/bin/python tools/test_verify_dppa.py --pg   # master PostgreSQL (DATABASE_URL)
"""
import copy
import json
import os
import sys
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import verify_dppa as v  # noqa: E402

SAMPEL = os.path.join(v.ROOT, "5.16 Koordinasi Pemanfaatan Portal Pelayanan Pemerintah "
                               "Daerah Yang Terintegrasi.pdf")
ACUAN = date(2026, 11, 4)

gagal = 0


def cek(nama, kondisi, detail=""):
    global gagal
    print(("OK    " if kondisi else "GAGAL ") + nama + (f"  ({detail})" if detail and not kondisi else ""))
    if not kondisi:
        gagal += 1


def main():
    doc = v.extract(SAMPEL, "DPA", 2026)
    with open(v.KAMUS, encoding="utf-8") as f:
        kamus = json.load(f)
    if "--pg" in sys.argv:
        dsn = os.environ.get("DATABASE_URL")
        if not dsn:
            sys.exit("--pg butuh DATABASE_URL; jalankan: set -a; . ./.env; set +a")
        mst = v.Master(dsn)
    else:
        mst = v.Master()

    # 1. ekstraksi
    h = doc["header"]
    cek("header sub kegiatan", h["Sub Kegiatan"].get("kode") == "2.16.03.2.02.0025")
    cek("alokasi tahun", h["Alokasi Tahun"]["rupiah"] == 27_300_000)
    cek("6 rekening", [r["kode"] for r in doc["rekening"]][-1] == "5.1.02.02.001.00046"
        and len(doc["rekening"]) == 6)
    cek("uraian rekening utuh", doc["rekening"][-1]["uraian"] ==
        "Belanja Jasa Konversi Aplikasi/Sistem Informasi")
    cek("2 item", [i["uraian"] for i in doc["item"]] ==
        ["Layanan AI ChatGPT Plus", "Layanan WhatsApp Bussines"])
    cek("harga item", [i["setelah"]["harga"] for i in doc["item"]] == [12_300_000, 15_000_000])
    cek("4 level indikator", [r["level"] for r in doc["indikator"]] ==
        ["capaian", "masukan", "keluaran", "hasil"])
    cek("realisasi 12 bulan", len(doc["realisasi"]) == 12 and doc["realisasi"]["februari"] == 27_300_000)
    cek("tanggal dokumen", doc["tanggal"] == date(2026, 3, 16))

    # 2. temuan sampel
    base, _ = v.validate(doc, mst, kamus, ACUAN)
    rules = sorted({t["rule_id"] for t in base})
    cek("temuan sampel", rules == ["ORG", "VR-02", "VR-06", "VR-08", "VR-16", "VR-17", "VR-18", "VR-19"],
        rules)
    vr02 = next(t for t in base if t["rule_id"] == "VR-02")
    cek("VR-02 error + pengganti 0042", vr02["severity"] == "E" and vr02["diharapkan"] == "2.16.03.2.02.0042")
    cek("VR-02 bersandar master provisional", vr02["master_provisional"] is True)
    cek("VR-16 tidak bersandar master", all(not t["master_provisional"] for t in base
                                            if t["rule_id"] == "VR-16"))
    cek("tanpa temuan aritmatika", not any(t["rule_id"] in ("VR-11", "VR-12", "VR-13", "VR-14")
                                           for t in base))

    # jenis & tahun anggaran pilihan pengguna divalidasi, bukan diekstrak setengah
    for jenis, tahun, nama in (("RKA", 2026, "jenis salah"), ("DPA", 2025, "tahun salah")):
        try:
            v.extract(SAMPEL, jenis, tahun)
            cek(f"{nama} ditolak", False, "tidak ada EkstraksiError")
        except v.EkstraksiError:
            cek(f"{nama} ditolak", True)
    cek("ekstraksi sampel konsisten", doc["masalah"] == [], doc["masalah"])

    # VR-17 hanya untuk jasa yang objek PPN: honorarium perorangan dikecualikan
    d = copy.deepcopy(doc)
    for it in d["item"]:
        it["rekening"] = "5.1.02.02.001.00003"  # Honorarium Narasumber ... (master)
    T, _ = v.validate(d, mst, kamus, ACUAN)
    cek("VR-17 tidak untuk honorarium", not any(t["rule_id"] == "VR-17" for t in T))

    # VR-16: belanja pegawai tanpa spesifikasi dikecualikan; barang yang mengulang uraian cukup Info
    def vr16(rekening, spesifikasi):
        d = copy.deepcopy(doc)
        for it in d["item"]:
            it["rekening"], it["spesifikasi"] = rekening, spesifikasi
        return [x["severity"] for x in v.validate(d, mst, kamus, ACUAN)[0] if x["rule_id"] == "VR-16"]
    cek("VR-16 tidak untuk belanja pegawai", vr16("5.1.01.01.001.00001", None) == [])
    d = copy.deepcopy(doc)
    for it in d["item"]:
        it["rekening"], it["spesifikasi"] = "5.1.02.01.001.00024", it["uraian"]
    sev = [x["severity"] for x in v.validate(d, mst, kamus, ACUAN)[0] if x["rule_id"] == "VR-16"]
    cek("VR-16 barang mengulang = Info", sev == ["I", "I"], sev)
    cek("VR-16 jasa tanpa spesifikasi = Warning", vr16("5.1.02.02.001.00046", None) == ["W", "W"])

    # skor: potongan dibatasi per rule (W maks 15, I maks 3), Error tanpa batas
    def t(rule, sev, status="OPEN"):
        return {"rule_id": rule, "severity": sev, "status": status}
    cek("skor batas warning", v.skor([t("VR-16", "W")] * 20) == 85)
    cek("skor batas info", v.skor([t("ORG", "I")] * 9) == 97)
    cek("skor error tanpa batas", v.skor([t("VR-02", "E")] * 3 + [t("VR-16", "W")] * 4) == 25)
    cek("skor abaikan override", v.skor([t("VR-02", "E", "OVERRIDE")]) == 100)

    # kode lintas urusan X.XX (program penunjang) dicocokkan ke kode konkret dokumen
    cek("wildcard sub kegiatan X.XX", (mst.subkegiatan("2.16.01.2.01.0001") or {})["kode"] == "X.XX.01.2.01.0001")
    cek("wildcard hierarki X.XX", (mst.hierarki("2.16.01") or {})["kode"] == "X.XX.01")
    cek("kode persis tetap diutamakan", mst.subkegiatan("2.16.03.2.02.0025")["kode"] == "2.16.03.2.02.0025")

    # 3. mutasi
    kunci = {(t["rule_id"], t["pesan"]) for t in base}

    def mutasi(nama, ubah, rule, tgl=ACUAN):
        d = copy.deepcopy(doc)
        ubah(d)
        T, _ = v.validate(d, mst, kamus, tgl)
        baru = [t["rule_id"] for t in T if (t["rule_id"], t["pesan"]) not in kunci]
        cek(f"mutasi: {nama} -> {rule}", rule in baru, baru)

    mutasi("harga salah", lambda d: d["item"][0]["setelah"].update(harga=12_000_000), "VR-11")
    mutasi("PPN 11% jumlah tetap", lambda d: d["item"][1]["setelah"].update(ppn_persen=11.0), "VR-11")
    mutasi("rekening ≠ jumlah item", lambda d: d["rekening"][-1].update(setelah=28_000_000), "VR-12")
    mutasi("total sub kegiatan beda", lambda d: d["total"].update(sub_kegiatan_setelah=27_000_000), "VR-12")
    mutasi("selisih salah", lambda d: d["rekening"][0].update(selisih=500_000), "VR-13")
    mutasi("realisasi kurang", lambda d: d["realisasi"].update(februari=27_000_000), "VR-14")
    mutasi("item duplikat", lambda d: d["item"].append(copy.deepcopy(d["item"][0])), "VR-15")
    mutasi("rekening fiktif", lambda d: d["rekening"][-1].update(kode="5.1.02.02.001.99999"), "VR-05")
    mutasi("nomenklatur sub kegiatan", lambda d: d["header"]["Sub Kegiatan"].update(uraian="Koordinasi portal"),
           "VR-03")
    mutasi("program salah induk", lambda d: d["header"]["Program"].update(kode="2.16.02"), "VR-04")
    mutasi("kode tidak ada", lambda d: d["header"]["Sub Kegiatan"].update(kode="2.16.03.2.02.9999"), "VR-01")
    mutasi("kode konflik", lambda d: d["header"]["Sub Kegiatan"].update(kode="3.29.05.3.03.0001"), "VR-02")
    mutasi("sumber dana fiktif", lambda d: d["sumber_dana_rincian"][0].update(nilai="Dana XYZ"), "VR-07")
    mutasi("satuan keluaran", lambda d: d["indikator"][2].update(target_setelah="4 Dokumen"), "VR-10")
    mutasi("spesifikasi kosong", lambda d: d["item"][0].update(spesifikasi=None), "VR-16")
    mutasi("disusun setelah penonaktifan", lambda d: d.update(tanggal=date(2026, 6, 1)), "VR-21")

    print(f"\n{'SEMUA LULUS' if not gagal else f'{gagal} GAGAL'}")
    sys.exit(1 if gagal else 0)


if __name__ == "__main__":
    main()
