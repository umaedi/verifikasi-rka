#!/usr/bin/env python3
"""
Prototipe verifikasi DPPA/RKA hasil SIPD (PDF digital) terhadap master Sprint 0.

Tahapan (PRD §5): pra-cek -> ekstraksi -> normalisasi -> validasi rule VR-01..VR-21.

Pemakaian:
    python3 tools/verify_dppa.py "5.16 Koordinasi ... Terintegrasi.pdf"
    python3 tools/verify_dppa.py dok.pdf --tanggal-acuan 2026-11-04 --out data/hasil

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

import pdfplumber

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MASTER_DB = os.path.join(ROOT, "data", "master", "master.sqlite")
LAMPIRAN_DB = os.path.join(ROOT, "data", "master", "lampiran.sqlite")
KAMUS = os.path.join(ROOT, "data", "rules", "kamus.json")
MANIFEST = os.path.join(ROOT, "data", "manifest", "scope.json")

BULAN = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus",
         "september", "oktober", "november", "desember"]
REK_RE = re.compile(r"^\d(?:\.\d{1,5}){0,5}$")
RP_RE = re.compile(r"^-?\(?Rp-?[\d.]+(?:,\d+)?\)?$")
LEVEL_IND = ("capaian", "masukan", "keluaran", "hasil")

# skor kepatuhan selama uji coba (PRD D19, §7.6)
BOBOT = {"E": 20, "W": 5, "I": 1}


# ------------------------------------------------------------------ util
def rupiah(s):
    """'Rp27.300.000,00' -> 27300000 (integer rupiah, PRD §8)."""
    if s is None:
        return None
    neg = s.strip().startswith("-") or s.strip().startswith("(")
    num = re.sub(r"[^\d,]", "", s)
    if not num:
        return None
    whole, _, sen = num.partition(",")
    val = int(whole or 0) + (1 if sen and int(sen) >= 50 else 0)
    return -val if neg else val


def angka(s):
    """Angka volume gaya Indonesia: '1.000' -> 1000, '0,5' -> 0.5."""
    s = s.replace(".", "").replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def norm(t):
    return re.sub(r"[^a-z0-9]+", " ", (t or "").lower()).strip()


def fmt_rp(v):
    return "Rp" + f"{v:,}".replace(",", ".") if v is not None else "-"


def parse_tanggal(teks):
    m = re.search(r"tanggal\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})", teks, re.I)
    if not m or m.group(2).lower() not in BULAN:
        return None
    return date(int(m.group(3)), BULAN.index(m.group(2).lower()) + 1, int(m.group(1)))


def lines_of(page, tol=2.0):
    """Kelompokkan kata per baris visual: [{'top', 'words', 'text'}]."""
    words = sorted(page.extract_words(), key=lambda w: (w["top"], w["x0"]))
    out = []
    for w in words:
        if out and abs(w["top"] - out[-1]["top"]) <= tol:
            out[-1]["words"].append(w)
        else:
            out.append({"top": w["top"], "words": [w]})
    for ln in out:
        ln["words"].sort(key=lambda w: w["x0"])
        ln["text"] = " ".join(w["text"] for w in ln["words"])
    return out


def zone_text(words, lo, hi):
    return " ".join(w["text"] for w in words if lo <= (w["x0"] + w["x1"]) / 2 < hi).strip()


# ------------------------------------------------------------------ ekstraksi
def extract(pdf_path):
    doc = {"file": os.path.basename(pdf_path), "header": {}, "indikator": [],
           "rekening": [], "item": [], "sumber_dana_rincian": [], "total": {},
           "realisasi": {}, "tanggal": None, "halaman": 0, "text_layer": True}
    with pdfplumber.open(pdf_path) as pdf:
        doc["halaman"] = len(pdf.pages)
        pages = [(i + 1, p, lines_of(p)) for i, p in enumerate(pdf.pages)]
        if sum(len(p.chars) for _, p, _ in pages) < 100:
            doc["text_layer"] = False
            return doc
        full = "\n".join(ln["text"] for _, _, lns in pages for ln in lns)
        doc["judul"] = " ".join(ln["text"] for ln in pages[0][2][:4])
        doc["tanggal"] = parse_tanggal(full)
        extract_header(pages, doc)
        extract_indikator(pages, doc)
        extract_belanja(pages, doc)
        extract_realisasi(pages, doc)
    return doc


def extract_header(pages, doc):
    keys = ["Nomor DPPA", "Nomor DPA", "Nomor RKA", "Urusan Pemerintahan", "Bidang Urusan",
            "Program", "Kegiatan", "Organisasi", "Unit", "Alokasi Tahun -1", "Alokasi Tahun",
            "Alokasi Tahun + 1", "Sub Kegiatan", "Sumber Pendanaan", "Lokasi",
            "Keluaran Sub Kegiatan", "Waktu Pelaksanaan", "Keterangan"]
    h = doc["header"]
    last = None
    for pno, _, lns in pages:
        for ln in lns:
            m = re.match(r"^(.+?)\s:\s?(.*)$", ln["text"])
            if m and m.group(1).strip() in keys:
                last = m.group(1).strip()
                h[last] = {"nilai": m.group(2).strip(), "halaman": pno}
            elif last == "Keluaran Sub Kegiatan" and ln["words"][0]["x0"] > 150 \
                    and not re.match(r"^\S+\s:", ln["text"]):
                h[last]["nilai"] += " " + ln["text"]
            else:
                last = None
    for k in ("Urusan Pemerintahan", "Bidang Urusan", "Program", "Kegiatan",
              "Organisasi", "Unit", "Sub Kegiatan"):
        if k in h:
            m = re.match(r"^([\dX.]+)\s+-\s+(.*)$", h[k]["nilai"])
            if m:
                h[k]["kode"], h[k]["uraian"] = m.group(1), m.group(2).strip()
    for k in ("Alokasi Tahun -1", "Alokasi Tahun", "Alokasi Tahun + 1"):
        if k in h:
            h[k]["rupiah"] = rupiah(h[k]["nilai"])


def extract_indikator(pages, doc):
    """Tabel indikator kegiatan: label | TU sebelum | target sebelum | TU setelah | target setelah."""
    for pno, _, lns in pages:
        hdr = next((ln for ln in lns if ln["text"].startswith("Tolak Ukur Kerja")), None)
        if not hdr:
            continue
        tolak = [w["x0"] for w in hdr["words"] if w["text"] == "Tolak"]
        target = [w["x0"] for w in hdr["words"] if w["text"] == "Target"]
        if len(tolak) < 2 or not target:
            continue
        # judul "Tolak Ukur Kerja" ditulis di tengah kolom, jadi batas kolom diambil
        # dari awal teks isian; sisi "setelah" = cermin sisi "sebelum" + offset tetap
        off = tolak[1] - tolak[0]
        isi = [w["x0"] for ln in lns if ln["top"] > hdr["top"]
               for w in ln["words"] if 75 < w["x0"] < tolak[0]]
        b1 = (min(isi) if isi else 80) - 3
        b2 = target[0] - 6
        b = [0, b1, b2, b1 + off, b2 + off, 2000]
        rows, cur = [], None
        for ln in lns:
            if ln["top"] <= hdr["top"]:
                continue
            if re.match(r"^(Sub Kegiatan|Keterangan|Rincian Perhitungan)\b", ln["text"]):
                break
            cells = [zone_text(ln["words"], b[i], b[i + 1]) for i in range(5)]
            if cells[2]:  # baris yang memuat target = awal baris tabel
                cur = {"label": cells[0], "tu_sebelum": cells[1], "target_sebelum": cells[2],
                       "tu_setelah": cells[3], "target_setelah": cells[4], "halaman": pno}
                rows.append(cur)
            elif cur:
                for key, c in zip(["label", "tu_sebelum", None, "tu_setelah", None], cells):
                    if key and c:
                        cur[key] = (cur[key] + " " + c).strip()
        for r in rows:
            r["level"] = next((lv for lv in LEVEL_IND if lv in r["label"].lower()), r["label"])
        if rows:
            doc["indikator"] = rows
            return


def extract_belanja(pages, doc):
    cols = None
    pending_item, last_group = None, None
    for pno, _, lns in pages:
        for ln in lns:
            t = ln["text"]
            if t.startswith("Koefisien"):
                hx = [((w["x0"] + w["x1"]) / 2, w["text"]) for w in ln["words"]
                      if w["text"] in ("Koefisien", "Satuan", "Harga", "PPN", "Jumlah")]
                names = ["koef", "satuan", "harga", "ppn", "jumlah"]
                cols = {f"{n}_{s}": hx[i + 5 * j][0]
                        for j, s in enumerate(("sebelum", "setelah")) for i, n in enumerate(names)}
                bert = [w for l2 in lns for w in l2["words"] if w["text"] == "Bertambah"]
                cols["selisih"] = (bert[0]["x0"] + bert[0]["x1"]) / 2 if bert else 950
                # zona angka dimulai di tepi kiri judul "Koefisien" pertama
                cols["_num_lo"] = next(w["x0"] for w in ln["words"] if w["text"] == "Koefisien") - 5
                continue
            if cols is None:
                continue
            if t.startswith("Jumlah Anggaran Sub Kegiatan"):
                vals = [w for w in ln["words"] if RP_RE.match(w["text"])]
                if vals:
                    doc["total"]["sub_kegiatan_sebelum"] = rupiah(vals[0]["text"])
                    doc["total"]["sub_kegiatan_setelah"] = rupiah(vals[-1]["text"])
                    doc["total"]["halaman"] = pno
                cols = None
                continue
            uraian = zone_text(ln["words"], 115, cols["_num_lo"])
            nums = {}
            for w in ln["words"]:
                c = (w["x0"] + w["x1"]) / 2
                if c < cols["_num_lo"]:
                    continue
                key = min((k for k in cols if not k.startswith("_")), key=lambda k: abs(cols[k] - c))
                nums[key] = (nums.get(key, "") + " " + w["text"]).strip()
            first = ln["words"][0]
            pos = {"halaman": pno, "top": round(ln["top"], 1)}

            if REK_RE.match(first["text"]) and first["x0"] < 100:
                doc["rekening"].append({
                    "kode": first["text"], "uraian": uraian, **pos,
                    "sebelum": rupiah(nums.get("jumlah_sebelum")),
                    "setelah": rupiah(nums.get("jumlah_setelah")),
                    "selisih": rupiah(nums.get("selisih"))})
                last_group = None
            elif t.startswith("[ # ]") or t.startswith("[ - ]"):
                last_group = {"jenis": t[:5], "uraian": t[5:].split(" Rp")[0].strip(), **pos}
            elif t.startswith("Sumber Dana:"):
                sd = t.split(":", 1)[1].strip()
                doc["sumber_dana_rincian"].append({"nilai": sd, **pos})
            elif t.startswith("Spesifikasi:") and doc["item"]:
                doc["item"][-1]["spesifikasi"] = t.split(":", 1)[1].strip()
            elif "koef_sebelum" in nums or "koef_setelah" in nums:
                it = {"uraian": pending_item["uraian"] if pending_item else "",
                      "halaman": pno, "top": pending_item["top"] if pending_item else pos["top"],
                      "rekening": doc["rekening"][-1]["kode"] if doc["rekening"] else "",
                      "spesifikasi": None}
                for s in ("sebelum", "setelah"):
                    koef = nums.get(f"koef_{s}", "")
                    vol = None
                    if koef:
                        vol = 1.0
                        for n in re.findall(r"\d[\d.,]*", koef):
                            vol *= angka(n) or 0
                    ppn = nums.get(f"ppn_{s}", "")
                    it[s] = {"koefisien": koef, "volume": vol,
                             "satuan": nums.get(f"satuan_{s}", ""),
                             "harga": rupiah(nums.get(f"harga_{s}")),
                             "ppn_persen": float(ppn.rstrip("%").replace(",", ".")) if ppn else None,
                             "jumlah": rupiah(nums.get(f"jumlah_{s}"))}
                it["selisih"] = rupiah(nums.get("selisih"))
                doc["item"].append(it)
                pending_item = None
            elif uraian and not nums:
                pending_item = {"uraian": uraian, **pos}


def extract_realisasi(pages, doc):
    for pno, _, lns in pages:
        for ln in lns:
            m = re.match(r"^(%s)\s+(-?Rp[\d.,]+)" % "|".join(b.capitalize() for b in BULAN),
                         ln["text"])
            if m:
                doc["realisasi"][m.group(1).lower()] = rupiah(m.group(2))
                doc["realisasi_halaman"] = pno
            elif doc["realisasi"] and re.match(r"^Jumlah\s+Rp", ln["text"]):
                doc["total"]["realisasi_jumlah"] = rupiah(ln["text"].split()[1])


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
            if row["indikator"] and norm(r["indikator"]) == norm(row["indikator"]):
                return r
        return None

    def cari_indikator(self, teks):
        return [r for r in self.q("SELECT * FROM master_subkegiatan WHERE status='aktif'")
                if norm(r["indikator"]) == norm(teks)]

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
class Temuan(list):
    def add(self, rule, sev, pesan, lokasi=None, kode="", diharapkan="", aktual="", rujukan="",
            master=False):
        """master: baris master yang menjadi dasar temuan (None = kode tidak ada di master),
        False bila temuan tidak bersandar pada master. Dasar yang belum diverifikasi BPKAD
        ditandai master_provisional (PRD FR-07c, D17)."""
        self.append({"rule_id": rule, "severity": sev, "pesan": pesan,
                     "halaman": (lokasi or {}).get("halaman", ""),
                     "baris": (lokasi or {}).get("baris", ""), "kode": kode,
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
    ev.update({k: "dievaluasi" for k in ("VR-01", "VR-02", "VR-03", "VR-21")})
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
    if row is not None and norm(row["uraian"]) != norm(sk_uraian):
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
        elif norm(hr["uraian"]) != norm(f.get("uraian")):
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
                          {"halaman": it["halaman"], "baris": it["uraian"]}, it["rekening"],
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
    if row is not None and kel and norm(kel) != norm(row["indikator"]):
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
                      {"halaman": it["halaman"], "baris": it["uraian"]}, it["rekening"],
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
                  {"halaman": it["halaman"], "baris": it["uraian"]}, it["rekening"],
                  diharapkan=fmt_rp(b - a), aktual=fmt_rp(it["selisih"]))

    # VR-14 rencana realisasi bulanan
    ev["VR-14"] = "dievaluasi" if doc["realisasi"] else "tidak ada tabel realisasi"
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
        key = (it["rekening"], norm(it["uraian"]), json.dumps(it.get("setelah"), sort_keys=True))
        if key in seen:
            T.add("VR-15", "W", "Item duplikat (rekening, uraian, dan nilai identik).",
                  {"halaman": it["halaman"], "baris": it["uraian"]}, it["rekening"])
        seen[key] = it

    # VR-16 .. VR-19 kewajaran
    ev.update({k: "dievaluasi" for k in ("VR-16", "VR-17", "VR-18", "VR-19")})
    rek_nama = {r["kode"]: r["uraian"] for r in doc["rekening"]}
    jasa = tuple(kamus.get("objek_jasa_pihak_ketiga", []))
    for it in doc["item"]:
        loc = {"halaman": it["halaman"], "baris": it["uraian"]}
        sp = it.get("spesifikasi")
        if not sp:
            T.add("VR-16", "W", "Spesifikasi item tidak diisi.", loc, it["rekening"])
        elif norm(sp) == norm(it["uraian"]):
            T.add("VR-16", "W", "Spesifikasi hanya mengulang uraian; tidak cukup untuk menilai "
                  "kewajaran harga.", loc, it["rekening"], aktual=sp)
        ppn = (it.get("setelah") or {}).get("ppn_persen")
        if ppn == 0 and it["rekening"].startswith(jasa):
            T.add("VR-17", "W", "PPN 0% pada belanja jasa pihak ketiga; lampirkan dasar pembebasan.",
                  loc, it["rekening"], aktual="0%", rujukan="Ketentuan perpajakan (PPN)")
        teks = f"{it['uraian']} {sp or ''}".lower()
        hit = [k for k in kamus["uraian_tidak_lazim"]["kata_kunci"] if k in teks]
        if hit:
            T.add("VR-18", "W", f"Uraian \"{it['uraian']}\" tidak lazim untuk objek "
                  f"\"{rek_nama.get(it['rekening'], it['rekening'])}\" (kata kunci: {', '.join(hit)}).",
                  loc, it["rekening"], aktual=it["uraian"], rujukan="Kamus internal VR-18")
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
    aktif = [t for t in temuan if t["status"] in ("OPEN", "ACCEPT")]
    return max(0, 100 - sum(BOBOT[t["severity"]] for t in aktif))


# ------------------------------------------------------------------ CLI
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("--tanggal-acuan", default=date.today().isoformat(),
                    help="tanggal status master yang dipakai (default: hari ini)")
    ap.add_argument("--out", default=os.path.join(ROOT, "data", "hasil"))
    args = ap.parse_args()

    tgl = date.fromisoformat(args.tanggal_acuan)
    doc = extract(args.pdf)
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
