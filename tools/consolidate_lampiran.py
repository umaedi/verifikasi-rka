#!/usr/bin/env python3
"""
Konsolidasi lampiran G (organisasi), H (sumber pendanaan), dan J (rekening).

Berbeda dari seksi C, sifat sumbernya tidak seragam:

- G  : 2021 dan 2024 sama-sama memuat daftar lengkap; 2024 adalah snapshot
       terbaru. Tidak ada lampiran PENONAKTIFAN_G.
- H  : setiap Perubahan hanya memuat baris yang berubah/baru (terbukti dari
       irisan antar tahun yang nyaris kosong), sehingga master bersifat
       akumulatif. Status nonaktif HANYA dari PENONAKTIFAN_H eksplisit.
- J  : sama seperti H (diff), status nonaktif HANYA dari PENONAKTIFAN_K.

Karena daftar penonaktifan bersifat kumulatif (tahun berikutnya mengulang
penonaktifan lama), bukti dicari dengan memindai maju dari tahun terakhir
kode tersebut muncul.

Keluaran (di data/master/):
    organisasi.csv            sumber_pendanaan.csv        rekening.csv
    organisasi_history.csv    sumber_pendanaan_history.csv rekening_history.csv
    penonaktifan_lampiran.csv
    lampiran.sqlite
    lampiran-manifest.json
"""
import argparse
import csv
import json
import os
import re
import sqlite3
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(ROOT, "data", "manifest", "scope.json")
RAW = os.path.join(ROOT, "data", "raw")
OUT = os.path.join(ROOT, "data", "master")

ACTIVE = "aktif"
INACTIVE = "nonaktif"

SECTION_SUFFIX = {
    "G": "G", "H": "H", "J": "J",
    "PENONAKTIFAN_G": "PG", "PENONAKTIFAN_H": "PH",
    "PENONAKTIFAN_J": "PJ", "PENONAKTIFAN_K": "PK",
}

SPECS = {
    "G": {"file": "organisasi", "mode": "snapshot", "evidence": None,
          "label": "Organisasi perangkat daerah"},
    "H": {"file": "sumber_pendanaan", "mode": "cumulative",
          "evidence": "PENONAKTIFAN_H", "label": "Sumber pendanaan"},
    "J": {"file": "rekening", "mode": "cumulative",
          "evidence": "PENONAKTIFAN_K", "label": "Rekening anggaran/LRA"},
}

MASTER_FIELDS = [
    "kind", "kode", "level", "uraian", "kode_1", "kode_2", "kode_3", "kode_4",
    "kode_5", "kode_6", "urusan", "flag", "status", "versi_regulasi",
    "versi_terakhir_aktif", "berlaku_mulai", "berlaku_sampai",
    "sumber_dokumen", "sumber_halaman", "halaman_penonaktifan",
    "tahun_penonaktifan", "bukti_status", "confidence", "status_validasi",
    "verified_by", "verified_at", "catatan",
    # paragraf penjelasan di bawah uraian ("Digunakan untuk mencatat ..."), versi terakhir yang memuatnya
    "keterangan",
]

HISTORY_FIELDS = [
    "kode", "versi", "short", "level", "uraian", "kode_1", "kode_2", "kode_3",
    "kode_4", "kode_5", "kode_6", "urusan", "flag", "halaman", "confidence",
]

PEN_FIELDS = ["section", "kode", "versi", "short", "uraian", "tahun", "halaman",
              "confidence"]


def load_manifest(path=MANIFEST):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def read_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def raw_path(short, section):
    return os.path.join(RAW, f"{short}-{SECTION_SUFFIX.get(section, section)}.csv")


def field(row, name):
    return (row.get(name) or "").strip()


def docs_with(manifest, section):
    return sorted([d for d in manifest["documents"]
                   if any(s["id"] == section for s in d["sections"])],
                  key=lambda d: d["ditetapkan"])


def row_key(section, row):
    """Kunci unik baris master per seksi."""
    kode = field(row, "kode").upper()
    if section == "G":
        # kode G memang dipakai bersama oleh Dinas dan turunannya (Cabang/UPTD),
        # pembeda resminya adalah penanda XXXX dan nomenklatur. Kolom urusan
        # tidak dipakai: sel gabungan vertikal sehingga hasil ekstraksinya
        # berupa potongan acak (mis. "Modal", "Menengah") yang beda antar tahun.
        return "|".join([kode, field(row, "flag"), field(row, "uraian")])
    return kode


def dedupe(rows, section):
    """Ambil satu baris per kunci; catat duplikat dalam satu snapshot."""
    snap, dups = {}, []
    for r in rows:
        if not field(r, "kode"):
            continue
        k = row_key(section, r)
        if k in snap:
            prev = snap[k]
            dups.append({
                "section": section, "kode": field(r, "kode"),
                "halaman": field(r, "page"), "uraian": field(r, "uraian"),
                "halaman_pertama": field(prev, "page"),
                "uraian_pertama": field(prev, "uraian"),
            })
            if len(field(r, "uraian")) > len(field(prev, "uraian")):
                snap[k] = r
        else:
            snap[k] = r
    return snap, dups


def norm_uraian(text):
    return re.sub(r"[^a-z0-9]+", " ", (text or "").lower()).strip()


def norm_numeric_code(kode):
    """Buang nol di depan tiap segmen (untuk mencocokkan perubahan format)."""
    return ".".join(str(int(x)) if x.isdigit() else x for x in kode.split("."))


# Lebar segmen format SIPD terkini (2025+), sama dengan kode pada DPPA.
# Dokumen 2021-2024 dan daftar penonaktifan memakai lebar lain
# (mis. 5.1.02.02.01.0046 dan H 1.1.1.01), sehingga harus diseragamkan.
CANON_WIDTHS = [1, 1, 2, 2, 3, 5]

# J (rekening anggaran/LRA) hanya akun 4, 5, 6; daftar PENONAKTIFAN_K juga
# memuat akun neraca (1-3) dan LO (7-8) yang di luar cakupan (Fase 2).
J_AKUN = {"4", "5", "6"}


def canon_kode(kode):
    parts = kode.split(".")
    if len(parts) > len(CANON_WIDTHS) or not all(p.isdigit() for p in parts):
        return kode
    return ".".join(str(int(p)).zfill(w) for p, w in zip(parts, CANON_WIDTHS))


def canonicalize(rows, section):
    """Seragamkan kode H/J ke format kanonis; kode asli disimpan di kode_sumber."""
    if section not in ("H", "J", "PENONAKTIFAN_H", "PENONAKTIFAN_K"):
        return rows
    out = []
    for r in rows:
        kode = field(r, "kode")
        if section == "PENONAKTIFAN_K" and kode.split(".")[0] not in J_AKUN:
            continue
        r = dict(r, kode_sumber=kode, kode=canon_kode(kode))
        for i, p in enumerate(r["kode"].split(".") if r["kode"] else [], start=1):
            r[f"kode_{i}"] = p
        out.append(r)
    return out


def build_section(manifest, section):
    spec = SPECS[section]
    docs = docs_with(manifest, section)
    years = [d["short"] for d in docs]
    snaps, dups = {}, []
    for d in docs:
        rows = canonicalize(read_csv(raw_path(d["short"], section)), section)
        snaps[d["short"]], dd = dedupe(rows, section)
        dups.extend(dd)

    # daftar penonaktifan per dokumen
    ev_docs = docs_with(manifest, spec["evidence"]) if spec["evidence"] else []
    pen_by_doc, pen = {}, {}
    for d in ev_docs:
        rows = {}
        for r in canonicalize(read_csv(raw_path(d["short"], spec["evidence"])),
                              spec["evidence"]):
            k = field(r, "kode").upper()
            if k:
                rec = dict(r, short=d["short"], versi=d["id"],
                           ditetapkan=d["ditetapkan"])
                rows[k] = rec
                pen.setdefault(k, []).append(rec)
        pen_by_doc[d["short"]] = rows

    # urutan kejadian: snapshot/diff lalu penonaktifan pada tanggal yang sama
    events = []
    for d in docs:
        mode = next((s.get("sifat", "snapshot") for s in d["sections"]
                     if s["id"] == section), "snapshot")
        events.append((d["ditetapkan"], 0 if mode == "snapshot" else 1,
                       "snap", mode, d))
    for d in ev_docs:
        events.append((d["ditetapkan"], 2, "pen", "pen", d))
    events.sort(key=lambda e: (e[0], e[1]))

    state, history = {}, []
    for date, _, typ, mode, d in events:
        if typ == "snap":
            rows = snaps[d["short"]]
            if mode == "snapshot":
                for k, st in state.items():
                    if st["aktif"] and k not in rows:
                        st["aktif"] = False
                        st["sampai"] = date
                        st["bukti"] = "tidak_tercantum_snapshot_berikut"
                        st["bukti_doc"] = d["id"]
                        st["drop_short"] = d["short"]
            for k, r in rows.items():
                st = state.get(k)
                if st is None:
                    state[k] = {"row": r, "aktif": True, "mulai": date,
                                "sampai": "", "bukti": "", "bukti_doc": "",
                                "bukti_page": "", "tahun_pen": "",
                                "last_doc": d, "last_short": d["short"],
                                "drop_short": "", "ket": ""}
                    st = state[k]
                else:
                    st["row"] = r
                    st["last_doc"] = d
                    st["last_short"] = d["short"]
                    if not st["aktif"]:
                        st["aktif"] = True
                        st["mulai"] = date
                        st["sampai"] = ""
                        st["bukti"] = ""
                        st["bukti_doc"] = ""
                        st["bukti_page"] = ""
                        st["tahun_pen"] = ""
                # perubahan kadang hanya mencantumkan uraian: keterangan lama dipertahankan
                ket = re.sub(r"\s+", " ", field(r, "keterangan")).strip()
                if ket:
                    st["ket"] = ket
                history.append({
                    "kode": field(r, "kode"), "versi": d["id"], "short": d["short"],
                    "level": field(r, "level"), "uraian": field(r, "uraian"),
                    "kode_1": field(r, "kode_1"), "kode_2": field(r, "kode_2"),
                    "kode_3": field(r, "kode_3"), "kode_4": field(r, "kode_4"),
                    "kode_5": field(r, "kode_5"), "kode_6": field(r, "kode_6"),
                    "urusan": field(r, "urusan"), "flag": field(r, "flag"),
                    "halaman": field(r, "page"), "confidence": field(r, "confidence"),
                })
        else:
            for k, r in pen_by_doc[d["short"]].items():
                st = state.get(k)
                if st is None:
                    state[k] = {"row": r, "aktif": False, "mulai": "",
                                "sampai": date, "bukti": "penonaktifan",
                                "bukti_doc": d["id"], "bukti_page": field(r, "page"),
                                "tahun_pen": field(r, "tahun"), "last_doc": None,
                                "last_short": "", "drop_short": ""}
                elif st["aktif"]:
                    st["aktif"] = False
                    st["sampai"] = date
                    st["bukti"] = "penonaktifan"
                    st["bukti_doc"] = d["id"]
                    st["bukti_page"] = field(r, "page")
                    st["tahun_pen"] = field(r, "tahun")

    # indeks uraian/kode ternormalisasi untuk mencari pengganti
    def find_replacement(k, row, drop_short):
        if not row:
            return ""
        later = years[years.index(drop_short) + 1:] if drop_short in years else []
        u = norm_uraian(field(row, "uraian"))
        for y in later:
            for kk, rr in snaps[y].items():
                if kk != k and u and norm_uraian(field(rr, "uraian")) == u:
                    return kk
        if section == "H":
            nk = norm_numeric_code(k)
            for y in later:
                for kk, rr in snaps[y].items():
                    if kk != k and norm_numeric_code(kk) == nk:
                        return kk
        return ""

    master, pen_rows = [], []
    for k in sorted(state):
        st = state[k]
        base = st["row"]
        aktif = st["aktif"]
        last_doc = st["last_doc"]
        kode_pengganti = ""
        if not aktif and st["bukti"] == "tidak_tercantum_snapshot_berikut":
            kode_pengganti = find_replacement(k, base, st.get("drop_short", ""))

        # baris penonaktifan untuk keluaran terpisah
        for p in pen.get(k, []):
            if st["bukti"] == "penonaktifan" and p["versi"] == st["bukti_doc"]:
                pen_rows.append({
                    "section": section, "kode": k, "versi": p["versi"],
                    "short": p["short"], "uraian": field(p, "uraian"),
                    "tahun": field(p, "tahun"), "halaman": field(p, "page"),
                    "confidence": field(p, "confidence"),
                })

        catatan = []
        if not aktif and st["bukti"] == "tidak_tercantum_snapshot_berikut":
            catatan.append("nonaktif tanpa entri penonaktifan eksplisit")
        if kode_pengganti:
            catatan.append(f"kemungkinan diganti kode {kode_pengganti}")
        if section == "G":
            catatan.append("kode organisasi memakai format lampiran G; kode DPPA dapat berbeda")
            if field(base, "flag"):
                catatan.append("penanda XXXX (cabang/UPTD)")
        if field(base, "kode_sumber") and field(base, "kode_sumber") != field(base, "kode"):
            catatan.append(f"kode di sumber: {field(base, 'kode_sumber')}")
        if st["tahun_pen"]:
            catatan.append(f"tahun penyusunan penonaktifan: {st['tahun_pen']}")

        versi = last_doc or next(
            (d for d in ev_docs if d["id"] == st["bukti_doc"]), docs[-1])
        master.append({
            "kind": section,
            "kode": field(base, "kode"),
            "level": field(base, "level"),
            "uraian": field(base, "uraian"),
            "kode_1": field(base, "kode_1"), "kode_2": field(base, "kode_2"),
            "kode_3": field(base, "kode_3"), "kode_4": field(base, "kode_4"),
            "kode_5": field(base, "kode_5"), "kode_6": field(base, "kode_6"),
            "urusan": "" if section == "G" else field(base, "urusan"),
            "flag": field(base, "flag"),
            "status": ACTIVE if aktif else INACTIVE,
            "versi_regulasi": versi["id"] if aktif else (st["bukti_doc"] or versi["id"]),
            "versi_terakhir_aktif": last_doc["id"] if last_doc else "",
            "berlaku_mulai": st["mulai"],
            "berlaku_sampai": st["sampai"],
            "sumber_dokumen": versi["id"],
            "sumber_halaman": field(base, "page"),
            "halaman_penonaktifan": st["bukti_page"],
            "tahun_penonaktifan": st["tahun_pen"],
            "bukti_status": "snapshot_terakhir" if aktif else st["bukti"],
            "confidence": field(base, "confidence") or "0.95",
            "status_validasi": "provisional",
            "verified_by": "",
            "verified_at": "",
            "catatan": "; ".join(catatan),
            "keterangan": st.get("ket", ""),
        })

    return {
        "section": section, "spec": spec, "docs": docs, "years": years,
        "snaps": snaps, "pen": pen, "master": master, "history": history,
        "pen_rows": pen_rows, "dups": dups,
        "latest": years[-1],
    }


def write_csv(path, rows, fields):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in fields})


def write_sqlite(path, results):
    if os.path.exists(path):
        os.remove(path)
    con = sqlite3.connect(path)
    cur = con.cursor()
    for sec, res in results.items():
        table = SPECS[sec]["file"]
        cur.execute(f"""
            CREATE TABLE master_{table} (
                kode TEXT, level TEXT, uraian TEXT,
                kode_1 TEXT, kode_2 TEXT, kode_3 TEXT, kode_4 TEXT,
                kode_5 TEXT, kode_6 TEXT, urusan TEXT, flag TEXT,
                status TEXT, versi_regulasi TEXT, versi_terakhir_aktif TEXT,
                berlaku_mulai TEXT, berlaku_sampai TEXT, sumber_dokumen TEXT,
                sumber_halaman INTEGER, halaman_penonaktifan INTEGER,
                tahun_penonaktifan TEXT, bukti_status TEXT, confidence REAL, status_validasi TEXT,
                verified_by TEXT, verified_at TEXT, catatan TEXT, keterangan TEXT
            )
        """)
        cur.execute(f"CREATE INDEX idx_{table}_status ON master_{table}(status)")
        cur.execute(f"CREATE INDEX idx_{table}_uraian ON master_{table}(uraian)")
        cur.executemany(
            f"INSERT INTO master_{table} VALUES (" + ",".join("?" * (len(MASTER_FIELDS) - 1)) + ")",
            [[r.get(k) for k in MASTER_FIELDS[1:]] for r in res["master"]],
        )
        cur.execute(f"""
            CREATE TABLE {table}_history (
                kode TEXT, versi TEXT, short TEXT, level TEXT, uraian TEXT,
                kode_1 TEXT, kode_2 TEXT, kode_3 TEXT, kode_4 TEXT,
                kode_5 TEXT, kode_6 TEXT, urusan TEXT, flag TEXT,
                halaman INTEGER, confidence REAL
            )
        """)
        cur.executemany(
            f"INSERT INTO {table}_history VALUES (" + ",".join("?" * 15) + ")",
            [[h.get(k) for k in HISTORY_FIELDS] for h in res["history"]],
        )

    cur.execute("""
        CREATE TABLE penonaktifan_lampiran (
            section TEXT, kode TEXT, versi TEXT, short TEXT, uraian TEXT,
            tahun TEXT, halaman INTEGER, confidence REAL
        )
    """)
    all_pen = [p for res in results.values() for p in res["pen_rows"]]
    cur.executemany(
        "INSERT INTO penonaktifan_lampiran VALUES (?,?,?,?,?,?,?,?)",
        [[p.get(k) for k in PEN_FIELDS] for p in all_pen],
    )
    con.commit()
    con.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=OUT)
    ap.add_argument("--section", action="append", choices=sorted(SPECS),
                    help="batasi seksi (boleh diulang)")
    args = ap.parse_args()

    manifest = load_manifest()
    sections = args.section or ["G", "H", "J"]
    os.makedirs(args.out, exist_ok=True)

    results, summary = {}, {}
    for sec in sections:
        res = build_section(manifest, sec)
        results[sec] = res
        base = SPECS[sec]["file"]
        write_csv(os.path.join(args.out, f"{base}.csv"), res["master"], MASTER_FIELDS)
        write_csv(os.path.join(args.out, f"{base}_history.csv"), res["history"],
                  HISTORY_FIELDS)
        counts = Counter(r["status"] for r in res["master"])
        summary[sec] = {
            "label": SPECS[sec]["label"],
            "mode": SPECS[sec]["mode"],
            "sumber": [{"short": d["short"], "versi": d["id"],
                        "baris": len(res["snaps"][d["short"]])} for d in res["docs"]],
            "penonaktifan_sumber": [
                {"short": d["short"], "baris": len(read_csv(
                    raw_path(d["short"], SPECS[sec]["evidence"])))}
                for d in docs_with(manifest, SPECS[sec]["evidence"])
            ] if SPECS[sec]["evidence"] else [],
            "master": {
                "total": len(res["master"]),
                "aktif": counts.get(ACTIVE, 0),
                "nonaktif": counts.get(INACTIVE, 0),
                "tanpa_bukti_penonaktifan": sum(
                    1 for r in res["master"]
                    if r["bukti_status"] == "tidak_tercantum_snapshot_berikut"),
                "kode_ganda": len(res["dups"]),
            },
        }

    all_pen = [p for res in results.values() for p in res["pen_rows"]]
    write_csv(os.path.join(args.out, "penonaktifan_lampiran.csv"), all_pen, PEN_FIELDS)
    write_sqlite(os.path.join(args.out, "lampiran.sqlite"), results)

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "seksi": summary,
    }
    with open(os.path.join(args.out, "lampiran-manifest.json"), "w",
              encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
