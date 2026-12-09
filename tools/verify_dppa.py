#!/usr/bin/env python3
"""
Verifikasi DPA/DPPA/RKA hasil SIPD (PDF digital) terhadap master Kepmendagri.

Tahapan (PRD §5): pra-cek -> ekstraksi (tools/ekstraksi_sipd.py, profil sesuai jenis
dokumen pilihan pengguna) -> validasi rule VR-01..VR-21.

Pemakaian:
    python3 tools/verify_dppa.py "5.16 Koordinasi ... Terintegrasi.pdf" --jenis DPA --tahun 2026
    python3 tools/verify_dppa.py rka.pdf --jenis RKA --tahun 2026 --tanggal-acuan 2026-11-04

Keluaran di <out>/<nama-file>/: ekstraksi.json, temuan.json, temuan.csv
"""
import argparse
import csv
import difflib
import json
import os
import re
import sqlite3
import sys
from datetime import date

from ekstraksi_sipd import BULAN, LEVEL_IND, PROFIL, EkstraksiError, extract, rupiah  # noqa: F401

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MASTER_DB = os.path.join(ROOT, "data", "master", "master.sqlite")
LAMPIRAN_DB = os.path.join(ROOT, "data", "master", "lampiran.sqlite")
KAMUS = os.path.join(ROOT, "data", "rules", "kamus.json")
MANIFEST = os.path.join(ROOT, "data", "manifest", "scope.json")


# skor kepatuhan selama uji coba (PRD D19, D24, §7.6): bobot per temuan, potongan
# dibatasi per rule per dokumen agar rule per-item tidak menenggelamkan skor (None = tanpa batas)
BOBOT = {"E": 20, "W": 5, "I": 1}
BATAS = {"E": None, "W": 15, "I": 3}


# ------------------------------------------------------------------ util
def norm(t):
    return re.sub(r"[^a-z0-9]+", " ", (t or "").lower()).strip()


def sama(a, b):
    """Nomenklatur/indikator sama setelah normalisasi, tanpa memedulikan spasi: teks master
    hasil ekstraksi Kepmendagri kadang memuat kata terpotong (mis. "Semest eran")."""
    return norm(a).replace(" ", "") == norm(b).replace(" ", "")


def fmt_rp(v):
    return "Rp" + f"{v:,}".replace(",", ".") if v is not None else "-"


# ------------------------------------------------------------------ master
class Master:
    """Akses master: PostgreSQL aplikasi bila dsn diberikan, selain itu SQLite hasil
    pipeline (master.sqlite + lampiran.sqlite di-ATTACH agar nama tabel sama)."""

    def __init__(self, dsn=None):
        if dsn:
            import psycopg
            from psycopg.rows import dict_row
            self.db = psycopg.connect(dsn, row_factory=dict_row, autocommit=True)
            self.ph = "%s"
        else:
            self.db = sqlite3.connect(MASTER_DB)
            self.db.row_factory = sqlite3.Row
            self.db.execute("ATTACH DATABASE ? AS lampiran", (LAMPIRAN_DB,))
            self.ph = "?"
        with open(MANIFEST, encoding="utf-8") as f:
            self.docs = {d["id"]: d for d in json.load(f)["documents"]}

    def q(self, sql, params=()):
        return self.db.execute(sql.replace("?", self.ph), params).fetchall()

    def q1(self, sql, params=()):
        rows = self.q(sql, params)
        return rows[0] if rows else None

    def close(self):
        self.db.close()

    def ref(self, versi, halaman):
        d = self.docs.get(versi)
        nama = f"Kepmendagri {d['nomor']}" if d else versi
        return f"{nama}, hal. {halaman}" if halaman else nama

    @staticmethod
    def wildcard(kode):
        """Kode lintas urusan di Kepmendagri ditulis X.XX (mis. program penunjang
        X.XX.01); dokumen memakai kode urusan & bidang konkret (2.16.01)."""
        seg = kode.split(".")
        return "X.XX." + ".".join(seg[2:]) if len(seg) >= 3 else None

    def _kode(self, tabel, kode):
        row = self.q1(f"SELECT * FROM {tabel} WHERE kode=?", (kode,))
        if row is None and self.wildcard(kode):
            row = self.q1(f"SELECT * FROM {tabel} WHERE kode=?", (self.wildcard(kode),))
        return row

    def subkegiatan(self, kode):
        return self._kode("master_subkegiatan", kode)

    def hierarki(self, kode):
        return self._kode("master_hierarki", kode)

    def pengganti(self, row):
        """kode_pengganti master bila ada; selain itu sub kegiatan aktif pada kegiatan
        yang sama dengan indikator identik (PRD D18)."""
        if row["kode_pengganti"]:
            r = self.subkegiatan(row["kode_pengganti"])
            if r is not None:
                return r
        keg = ".".join(row["kode"].split(".")[:5])
        for r in self.q("SELECT * FROM master_subkegiatan WHERE kode LIKE ? AND status='aktif'",
                        (keg + ".%",)):
            if row["indikator"] and sama(r["indikator"], row["indikator"]):
                return r
        return None

    def cari_indikator(self, teks):
        return [r for r in self.q("SELECT * FROM master_subkegiatan WHERE status='aktif'")
                if sama(r["indikator"], teks)]

    def rekening(self, kode):
        return self.q1("SELECT * FROM master_rekening WHERE kode=?", (kode,))

    def sumber_dana(self, uraian):
        return [r for r in self.q("SELECT * FROM master_sumber_pendanaan")
                if norm(r["uraian"]) == norm(uraian)]

    def organisasi(self, prefix):
        return self.q("SELECT * FROM master_organisasi WHERE kode LIKE ? AND flag=''",
                      (prefix + ".%",))


def status_pada(row, tgl):
    """Status kode master pada tanggal tertentu (berlaku_mulai/berlaku_sampai)."""
    if row is None:
        return "tidak_ditemukan"
    if row["status"] == "konflik":
        return "konflik"
    if row["berlaku_mulai"] and tgl.isoformat() < row["berlaku_mulai"]:
        return "belum_berlaku"
    if row["berlaku_sampai"] and tgl.isoformat() >= row["berlaku_sampai"]:
        return "nonaktif"
    return "aktif"


# ------------------------------------------------------------------ validasi
def loc_item(it, kolom):
    """Lokasi temuan satu item; ref menunjuk kolom isian bila item berasal dari PRA-RKA."""
    return {"halaman": it["halaman"], "baris": it["uraian"],
            "ref": f"{it['ref']}:{kolom}" if it.get("ref") else None}


class Temuan(list):
    def add(self, rule, sev, pesan, lokasi=None, kode="", diharapkan="", aktual="", rujukan="",
            master=False):
        """master: baris master yang menjadi dasar temuan (None = kode tidak ada di master),
        False bila temuan tidak bersandar pada master. Dasar yang belum diverifikasi BPKAD
        ditandai master_provisional (PRD FR-07c, D17)."""
        self.append({"rule_id": rule, "severity": sev, "pesan": pesan,
                     "halaman": (lokasi or {}).get("halaman", ""),
                     "baris": (lokasi or {}).get("baris", ""), "kode": kode,
                     "ref": (lokasi or {}).get("ref") or "",
                     "diharapkan": diharapkan, "aktual": aktual, "rujukan": rujukan,
                     "master_provisional": master is not False and
                     (master is None or master["status_validasi"] != "verified"),
                     "status": "OPEN"})


def validate(doc, mst, kamus, tgl_acuan):
    T = Temuan()
    ev = {}  # cakupan rule: dievaluasi / alasan tidak

    h = doc["header"]
    tgl_dok = doc["tanggal"]
    sk = h.get("Sub Kegiatan", {})
    sk_kode, sk_uraian = sk.get("kode"), sk.get("uraian", "")
    loc_sk = {"halaman": sk.get("halaman"), "baris": "Sub Kegiatan"}
    row = mst.subkegiatan(sk_kode) if sk_kode else None

    # VR-01 / VR-02 / VR-21 / VR-03
    ev.update({k: "dievaluasi" for k in ("VR-01", "VR-02", "VR-03")})
    ev["VR-21"] = "dievaluasi" if tgl_dok else "tidak dievaluasi: tanggal dokumen tidak tercantum"
    st_acuan = status_pada(row, tgl_acuan)
    st_dok = status_pada(row, tgl_dok) if tgl_dok else None
    if row is None:
        T.add("VR-01", "E", "Kode sub kegiatan tidak ditemukan pada master kab/kota.", loc_sk,
              sk_kode, aktual=sk_kode, master=None)
    elif st_acuan == "konflik":
        T.add("VR-02", "W", "Kode bertentangan di sumber regulasi: tercantum di pemutakhiran "
              "sekaligus penonaktifan. Perlu konfirmasi BPKAD.", loc_sk, sk_kode,
              rujukan=f"{mst.ref(row['sumber_dokumen'], row['sumber_halaman'])}; "
                      f"{mst.ref(row['versi_regulasi'], row['halaman_penonaktifan'])}", master=row)
    elif st_acuan == "nonaktif":
        pg = mst.pengganti(row)
        dok_note = ""
        if st_dok == "aktif":
            dok_note = (f" Pada tanggal dokumen ({tgl_dok:%d-%m-%Y}) kode masih berlaku; "
                        "penonaktifan berlaku untuk penganggaran TA 2026–2027 (Diktum KEEMPAT huruf b), "
                        "sehingga wajib disesuaikan pada pergeseran/perubahan berikutnya.")
        T.add("VR-02", "E",
              f"Kode sub kegiatan dinonaktifkan sejak {row['berlaku_sampai']}."
              + (f" Pengganti: {pg['kode']} — {pg['uraian']}." if pg else "") + dok_note,
              loc_sk, sk_kode, diharapkan=pg["kode"] if pg else "kode aktif", aktual=sk_kode,
              rujukan=mst.ref(row["versi_regulasi"], row["halaman_penonaktifan"]) +
              " (Lampiran II.C); Diktum KEEMPAT", master=row)
        if st_dok == "nonaktif":
            T.add("VR-21", "E", "Dokumen disusun setelah penonaktifan berlaku tetapi masih memakai "
                  "kode lama.", loc_sk, sk_kode, diharapkan=f"tanggal < {row['berlaku_sampai']}",
                  aktual=str(tgl_dok), rujukan="Diktum KEEMPAT/KEENAM", master=row)
    if row is not None and not sama(row["uraian"], sk_uraian):
        T.add("VR-03", "E", "Nomenklatur sub kegiatan berbeda dengan master.", loc_sk, sk_kode,
              diharapkan=row["uraian"], aktual=sk_uraian,
              rujukan=mst.ref(row["sumber_dokumen"], row["sumber_halaman"]), master=row)

    # VR-04 hierarki
    ev["VR-04"] = "dievaluasi"
    chain = [("Urusan Pemerintahan", 1), ("Bidang Urusan", 2), ("Program", 3), ("Kegiatan", 5)]
    for label, nseg in chain:
        f = h.get(label, {})
        kode = f.get("kode")
        loc = {"halaman": f.get("halaman"), "baris": label}
        if not kode:
            T.add("VR-04", "E", f"{label} tidak terbaca pada header.", loc)
            continue
        if sk_kode and ".".join(sk_kode.split(".")[:nseg]) != kode:
            T.add("VR-04", "E", f"Kode {label.lower()} tidak sesuai induk kode sub kegiatan.", loc,
                  kode, diharapkan=".".join(sk_kode.split(".")[:nseg]), aktual=kode)
        hr = mst.hierarki(kode)
        if hr is None or hr["status"] != "aktif":
            T.add("VR-04", "E", f"Kode {label.lower()} tidak aktif/tidak ada di master.", loc, kode,
                  aktual=kode, master=hr)
        elif not sama(hr["uraian"], f.get("uraian")):
            T.add("VR-04", "E", f"Nomenklatur {label.lower()} berbeda dengan master.", loc, kode,
                  diharapkan=hr["uraian"], aktual=f.get("uraian"),
                  rujukan=mst.ref(hr["sumber_dokumen"], hr["sumber_halaman"]), master=hr)

    # Organisasi (info; kode organisasi pemda tidak identik dengan format lampiran G)
    org = h.get("Organisasi", {})
    if org.get("kode"):
        seg = org["kode"].split(".")
        pola = ".".join(seg[:6])
        cand = mst.organisasi(pola)
        if cand and not any(norm(c["uraian"]) == norm(org.get("uraian")) for c in cand):
            T.add("ORG", "I", "Nama organisasi tidak sama dengan nomenklatur perangkat daerah "
                  f"untuk gabungan urusan {pola}.", {"halaman": org.get("halaman"),
                                                    "baris": "Organisasi"}, org["kode"],
                  diharapkan=" / ".join(c["uraian"] for c in cand), aktual=org.get("uraian"),
                  rujukan="Lampiran G (Kepmendagri 900.1.15.5-3406/2024)", master=cand[0])

    # VR-05 / VR-06 rekening
    ev.update({"VR-05": "dievaluasi", "VR-06": "dievaluasi"})
    for r in doc["rekening"]:
        loc = {"halaman": r["halaman"], "baris": r["kode"]}
        m = mst.rekening(r["kode"])
        if not r["kode"].startswith("5"):
            T.add("VR-05", "E", "Baris belanja memakai rekening di luar akun 5 (belanja).", loc,
                  r["kode"])
        if m is None:
            T.add("VR-05", "E", "Kode rekening tidak ditemukan pada master rekening anggaran.",
                  loc, r["kode"], master=None)
            continue
        if status_pada(m, tgl_acuan) != "aktif":
            T.add("VR-05", "E", f"Kode rekening berstatus {m['status']}.", loc, r["kode"],
                  rujukan=mst.ref(m["versi_regulasi"], m["halaman_penonaktifan"]), master=m)
        if norm(m["uraian"]) != norm(r["uraian"]):
            ratio = difflib.SequenceMatcher(None, norm(m["uraian"]), norm(r["uraian"])).ratio()
            T.add("VR-06", "W", f"Nomenklatur rekening berbeda dengan master (kemiripan {ratio:.0%}).",
                  loc, r["kode"], diharapkan=m["uraian"], aktual=r["uraian"],
                  rujukan=mst.ref(m["sumber_dokumen"], m["sumber_halaman"]), master=m)
    for it in doc["item"]:
        for fld in ("uraian", "spesifikasi"):
            teks = (it.get(fld) or "").lower()
            for salah, benar in kamus["salah_ketik"].items():
                if re.search(r"\b%s\b" % re.escape(salah), teks):
                    T.add("VR-06", "W", f"Kemungkinan salah ketik pada {fld} item: "
                          f"\"{salah}\" → \"{benar}\".",
                          loc_item(it, fld), it["rekening"],
                          diharapkan=benar, aktual=salah, rujukan="Kamus salah ketik")

    # VR-07 sumber dana
    ev["VR-07"] = "dievaluasi"
    sds = [(h["Sumber Pendanaan"]["nilai"], h["Sumber Pendanaan"]["halaman"], "Sumber Pendanaan")] \
        if "Sumber Pendanaan" in h else []
    sds += [(s["nilai"], s["halaman"], "Sumber Dana rincian") for s in doc["sumber_dana_rincian"]]
    for nilai, pg, lbl in sds:
        hits = mst.sumber_dana(nilai)
        aktif = [x for x in hits if x["status"] == "aktif"]
        if not aktif:
            T.add("VR-07", "E", "Sumber dana tidak ditemukan/aktif pada master sumber pendanaan.",
                  {"halaman": pg, "baris": lbl}, aktual=nilai, master=hits[0] if hits else None)
    if len({norm(s[0]) for s in sds}) > 1:
        T.add("VR-07", "E", "Sumber dana header tidak konsisten dengan rincian.",
              {"halaman": sds[0][1], "baris": "Sumber Pendanaan"},
              aktual=" / ".join(s[0] for s in sds))

    # VR-08 / VR-09 / VR-10 indikator
    ev.update({"VR-08": "dievaluasi", "VR-09": "dievaluasi", "VR-10": "dievaluasi"})
    kel = h.get("Keluaran Sub Kegiatan", {}).get("nilai", "")
    if row is not None and kel and not sama(kel, row["indikator"]):
        T.add("VR-08", "W", "Keluaran sub kegiatan berbeda dengan indikator master.",
              {"halaman": h["Keluaran Sub Kegiatan"]["halaman"], "baris": "Keluaran Sub Kegiatan"},
              sk_kode, diharapkan=row["indikator"], aktual=kel,
              rujukan=mst.ref(row["sumber_dokumen"], row["sumber_halaman"]), master=row)
    if row is not None and st_acuan == "nonaktif" and kel:
        lain = [x for x in mst.cari_indikator(kel) if x["kode"] not in (sk_kode, row["kode"])]
        if lain:
            T.add("VR-08", "W", "Indikator keluaran identik dengan sub kegiatan aktif "
                  f"{', '.join(x['kode'] for x in lain)}; indikasi kode seharusnya diganti.",
                  {"halaman": h["Keluaran Sub Kegiatan"]["halaman"], "baris": "Keluaran Sub Kegiatan"},
                  sk_kode, diharapkan=lain[0]["kode"], aktual=sk_kode,
                  rujukan=mst.ref(lain[0]["sumber_dokumen"], lain[0]["sumber_halaman"]),
                  master=lain[0])
    levels = {r["level"] for r in doc["indikator"]}
    for lv in LEVEL_IND:
        if lv not in levels:
            T.add("VR-09", "W", f"Indikator {lv} tidak ditemukan.", {"halaman": 1, "baris": lv})
    for r in doc["indikator"]:
        if not r["tu_setelah"] or not r["target_setelah"]:
            T.add("VR-09", "W", f"Tolak ukur/target indikator {r['level']} (setelah) kosong.",
                  {"halaman": r["halaman"], "baris": r["level"]})
        if r["level"] == "keluaran" and row is not None and row["satuan"]:
            sat = re.sub(r"^[\d.,]+\s*", "", r["target_setelah"])
            if norm(sat) != norm(row["satuan"]):
                T.add("VR-10", "W", "Satuan target keluaran tidak sesuai satuan master.",
                      {"halaman": r["halaman"], "baris": "keluaran"}, sk_kode,
                      diharapkan=row["satuan"], aktual=sat, master=row)

    # VR-11 aritmatika per item
    ev["VR-11"] = "dievaluasi"
    for it in doc["item"]:
        for s in ("sebelum", "setelah"):
            v = it.get(s) or {}
            if v.get("volume") is None or v.get("harga") is None or v.get("jumlah") is None:
                continue
            exp = round(v["volume"] * v["harga"] * (1 + (v["ppn_persen"] or 0) / 100))
            if abs(exp - v["jumlah"]) > 1:
                T.add("VR-11", "E", f"Jumlah item ({s}) ≠ koefisien × harga × (1+PPN).",
                      loc_item(it, "harga"), it["rekening"],
                      diharapkan=fmt_rp(exp), aktual=fmt_rp(v["jumlah"]))

    # VR-12 rekap berjenjang
    ev["VR-12"] = "dievaluasi"
    reks = {r["kode"]: r for r in doc["rekening"]}
    for s in ("sebelum", "setelah"):
        for kode, r in reks.items():
            anak = [c for c in reks if c.startswith(kode + ".") and c.count(".") == kode.count(".") + 1]
            if anak:
                tot = sum(reks[c][s] or 0 for c in anak)
            else:
                tot = sum((it.get(s) or {}).get("jumlah") or 0 for it in doc["item"] if it["rekening"] == kode)
            if r[s] is not None and tot != r[s]:
                T.add("VR-12", "E", f"Nilai rekening ({s}) ≠ jumlah rincian di bawahnya.",
                      {"halaman": r["halaman"], "baris": kode}, kode,
                      diharapkan=fmt_rp(tot), aktual=fmt_rp(r[s]))
        top = [r for k, r in reks.items() if "." not in k]
        sub_tot = doc["total"].get(f"sub_kegiatan_{s}")
        if top and sub_tot is not None and sum(r[s] or 0 for r in top) != sub_tot:
            T.add("VR-12", "E", f"Jumlah anggaran sub kegiatan ({s}) ≠ total rekening.",
                  {"halaman": doc["total"].get("halaman"), "baris": "Jumlah Anggaran Sub Kegiatan"},
                  diharapkan=fmt_rp(sum(r[s] or 0 for r in top)), aktual=fmt_rp(sub_tot))
    alok = h.get("Alokasi Tahun", {}).get("rupiah")
    if alok is not None and doc["total"].get("sub_kegiatan_setelah") not in (None, alok):
        T.add("VR-12", "E", "Alokasi tahun pada header ≠ jumlah anggaran sub kegiatan (setelah).",
              {"halaman": h["Alokasi Tahun"]["halaman"], "baris": "Alokasi Tahun"},
              diharapkan=fmt_rp(doc["total"]["sub_kegiatan_setelah"]), aktual=fmt_rp(alok))
    masukan = next((r for r in doc["indikator"] if r["level"] == "masukan"), None)
    if masukan and alok is not None and rupiah(masukan["target_setelah"]) not in (None, alok):
        T.add("VR-12", "E", "Target indikator masukan ≠ alokasi tahun.",
              {"halaman": masukan["halaman"], "baris": "masukan"},
              diharapkan=fmt_rp(alok), aktual=masukan["target_setelah"])

    # VR-13 selisih
    ev["VR-13"] = "dievaluasi"
    for r in doc["rekening"]:
        if None not in (r["sebelum"], r["setelah"], r["selisih"]) and \
                r["setelah"] - r["sebelum"] != r["selisih"]:
            T.add("VR-13", "E", "Selisih ≠ setelah − sebelum.", {"halaman": r["halaman"],
                  "baris": r["kode"]}, r["kode"], diharapkan=fmt_rp(r["setelah"] - r["sebelum"]),
                  aktual=fmt_rp(r["selisih"]))
    for it in doc["item"]:
        a, b = (it.get("sebelum") or {}).get("jumlah"), (it.get("setelah") or {}).get("jumlah")
        if None not in (a, b, it["selisih"]) and b - a != it["selisih"]:
            T.add("VR-13", "E", "Selisih item ≠ setelah − sebelum.",
                  loc_item(it, "harga"), it["rekening"],
                  diharapkan=fmt_rp(b - a), aktual=fmt_rp(it["selisih"]))

    # VR-14 rencana realisasi bulanan
    tanpa_realisasi = (f"tidak berlaku: {doc['jenis']} tidak memuat rencana realisasi"
                       if doc.get("jenis") in ("RKA", "PRA-RKA")
                       else "tidak dievaluasi: tabel rencana realisasi tidak ditemukan")
    ev["VR-14"] = "dievaluasi" if doc["realisasi"] else tanpa_realisasi
    if doc["realisasi"]:
        tot = sum(doc["realisasi"].values())
        acuan = doc["total"].get("sub_kegiatan_setelah", alok)
        if acuan is not None and tot != acuan:
            T.add("VR-14", "E", "Total rencana realisasi bulanan ≠ total anggaran.",
                  {"halaman": doc.get("realisasi_halaman"), "baris": "Rencana Realisasi"},
                  diharapkan=fmt_rp(acuan), aktual=fmt_rp(tot))
        jml = doc["total"].get("realisasi_jumlah")
        if jml is not None and jml != tot:
            T.add("VR-14", "E", "Baris 'Jumlah' realisasi ≠ penjumlahan 12 bulan.",
                  {"halaman": doc.get("realisasi_halaman"), "baris": "Jumlah"},
                  diharapkan=fmt_rp(tot), aktual=fmt_rp(jml))

    # VR-15 duplikat
    ev["VR-15"] = "dievaluasi"
    seen = {}
    for it in doc["item"]:
        key = (it["rekening"], norm(it["uraian"]), norm(it.get("spesifikasi")),
               json.dumps(it.get("setelah"), sort_keys=True))
        if key in seen:
            T.add("VR-15", "W", "Item duplikat (rekening, uraian, spesifikasi, dan nilai identik).",
                  loc_item(it, "uraian"), it["rekening"])
        seen[key] = it

    # VR-16 .. VR-19 kewajaran
    ev.update({k: "dievaluasi" for k in ("VR-16", "VR-17", "VR-18")})
    ev["VR-19"] = "dievaluasi" if doc["realisasi"] else tanpa_realisasi
    rek_nama = {r["kode"]: r["uraian"] for r in doc["rekening"]}
    jasa = tuple(kamus.get("objek_jasa_pihak_ketiga", []))
    bukan_ppn = kamus["ppn_bukan_objek"]
    spek = kamus["spesifikasi"]

    def objek_ppn(kode):
        """Jasa pihak ketiga yang merupakan objek PPN (nama rekening diambil dari master)."""
        if not kode.startswith(jasa) or kode.startswith(tuple(bukan_ppn["kode"])):
            return False
        m = mst.rekening(kode)
        nama = (m["uraian"] if m else rek_nama.get(kode, "")).lower()
        return not nama.startswith(tuple(bukan_ppn["uraian_rekening"]))
    for it in doc["item"]:
        loc = loc_item(it, "spesifikasi")
        sp = it.get("spesifikasi")
        if it["rekening"].startswith(tuple(spek["dikecualikan"])):
            pass  # belanja pegawai, hibah, bansos: item memang tanpa spesifikasi
        elif not sp:
            T.add("VR-16", "W", "Spesifikasi item tidak diisi.", loc, it["rekening"])
        elif norm(sp) == norm(it["uraian"]):
            sev = "I" if it["rekening"].startswith(tuple(spek["info_bila_mengulang"])) else "W"
            T.add("VR-16", sev, "Spesifikasi hanya mengulang uraian; tidak cukup untuk menilai "
                  "kewajaran harga.", loc, it["rekening"], aktual=sp)
        ppn = (it.get("setelah") or {}).get("ppn_persen")
        if ppn == 0 and objek_ppn(it["rekening"]):
            T.add("VR-17", "W", "PPN 0% pada belanja jasa pihak ketiga, padahal SSH belum termasuk PPN. "
                  "Anggarkan PPN bila penyedia PKP, atau lampirkan dasar pembebasan.",
                  loc_item(it, "ppn"), it["rekening"], aktual="0%", rujukan="Ketentuan perpajakan (PPN)")
        teks = f"{it['uraian']} {sp or ''}".lower()
        hit = [k for k in kamus["uraian_tidak_lazim"]["kata_kunci"] if k in teks]
        if hit:
            T.add("VR-18", "W", f"Uraian \"{it['uraian']}\" tidak lazim untuk objek "
                  f"\"{rek_nama.get(it['rekening'], it['rekening'])}\" (kata kunci: {', '.join(hit)}).",
                  loc_item(it, "uraian"), it["rekening"], aktual=it["uraian"], rujukan="Kamus internal VR-18")
    waktu = h.get("Waktu Pelaksanaan", {}).get("nilai", "").lower()
    bulan_ada = [b for b in BULAN if b in waktu]
    if doc["realisasi"]:
        tot = sum(doc["realisasi"].values())
        penuh = [b for b, v in doc["realisasi"].items() if tot and v == tot]
        if penuh and len(bulan_ada) == 2 and BULAN.index(bulan_ada[1]) > BULAN.index(bulan_ada[0]):
            T.add("VR-19", "I", f"Seluruh anggaran ({fmt_rp(tot)}) direncanakan terealisasi pada "
                  f"bulan {penuh[0].capitalize()}, padahal waktu pelaksanaan "
                  f"{bulan_ada[0].capitalize()}–{bulan_ada[1].capitalize()}.",
                  {"halaman": doc.get("realisasi_halaman"), "baris": penuh[0].capitalize()},
                  aktual=f"100% {penuh[0]}")

    ev["VR-20"] = "tidak dievaluasi: butuh riwayat anggaran tahun sebelumnya"
    return T, ev


def skor(temuan):
    potong = {}
    for t in temuan:
        if t["status"] in ("OPEN", "ACCEPT"):
            k = (t["rule_id"], t["severity"])
            potong[k] = potong.get(k, 0) + BOBOT[t["severity"]]
    total = sum(p if BATAS[sev] is None else min(p, BATAS[sev]) for (_, sev), p in potong.items())
    return max(0, 100 - total)


# ------------------------------------------------------------------ CLI
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("--jenis", required=True, choices=sorted(PROFIL), help="profil dokumen")
    ap.add_argument("--tahun", type=int, required=True, help="tahun anggaran")
    ap.add_argument("--tanggal-acuan", default=date.today().isoformat(),
                    help="tanggal status master yang dipakai (default: hari ini)")
    ap.add_argument("--out", default=os.path.join(ROOT, "data", "hasil"))
    args = ap.parse_args()

    tgl = date.fromisoformat(args.tanggal_acuan)
    doc = extract(args.pdf, args.jenis, args.tahun)
    if not doc["text_layer"]:
        print("PDF tidak memiliki text layer (scan): status EXTRACTED_NEEDS_REVIEW, "
              "akurasi ekstraksi tidak dijamin.")
        sys.exit(2)
    with open(KAMUS, encoding="utf-8") as f:
        kamus = json.load(f)
    temuan, cakupan = validate(doc, Master(), kamus, tgl)
    urut = {"E": 0, "W": 1, "I": 2}
    temuan.sort(key=lambda t: (urut[t["severity"]], t["rule_id"]))

    slug = re.sub(r"[^A-Za-z0-9]+", "-", os.path.splitext(os.path.basename(args.pdf))[0]).strip("-")
    out = os.path.join(args.out, slug)
    os.makedirs(out, exist_ok=True)
    meta = {"file": doc["file"], "tanggal_dokumen": str(doc["tanggal"]),
            "tanggal_acuan": str(tgl), "skor": skor(temuan),
            "jumlah": {s: sum(1 for t in temuan if t["severity"] == s) for s in "EWI"},
            "cakupan_rule": cakupan}
    with open(os.path.join(out, "ekstraksi.json"), "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2, default=str)
    with open(os.path.join(out, "temuan.json"), "w", encoding="utf-8") as f:
        json.dump({**meta, "temuan": temuan}, f, ensure_ascii=False, indent=2, default=str)
    with open(os.path.join(out, "temuan.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(temuan[0].keys()) if temuan else ["rule_id"])
        w.writeheader()
        w.writerows(temuan)

    h = doc["header"]
    print(f"Dokumen   : {doc['file']} ({doc['halaman']} hal.)")
    print(f"Sub keg.  : {h.get('Sub Kegiatan', {}).get('nilai', '-')}")
    print(f"Tanggal   : dokumen {doc['tanggal']} | acuan master {tgl}")
    print(f"Ekstraksi : {len(doc['rekening'])} rekening, {len(doc['item'])} item, "
          f"{len(doc['indikator'])} indikator, {len(doc['realisasi'])} bulan realisasi")
    print(f"Skor      : {meta['skor']}  (E={meta['jumlah']['E']} W={meta['jumlah']['W']} "
          f"I={meta['jumlah']['I']})\n")
    for t in temuan:
        print(f"[{t['severity']}] {t['rule_id']:6} hal.{t['halaman']} {t['kode'] or ''}")
        print(f"    {t['pesan']}")
        if t["diharapkan"] or t["aktual"]:
            print(f"    diharapkan: {t['diharapkan']} | aktual: {t['aktual']}")
        if t["rujukan"]:
            print(f"    rujukan: {t['rujukan']}")
    print(f"\nKeluaran: {out}")


if __name__ == "__main__":
    main()
