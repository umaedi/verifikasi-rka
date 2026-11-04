#!/usr/bin/env python3
"""
Konsolidasi master C (sub-kegiatan kabupaten/kota) dari snapshot Kepmendagri.

Asumsi yang divalidasi skrip ini: lampiran C setiap Perubahan adalah *snapshot*
lengkap (bukan diff). Validasi dilakukan dengan mencocokkan kode yang hilang
antar tahun terhadap daftar PENONAKTIFAN_C tahun berikutnya.

Keluaran:
    data/master/subkegiatan.csv          # master terkini (aktif + nonaktif)
    data/master/subkegiatan_history.csv  # riwayat per versi
    data/master/penonaktifan.csv         # daftar penonaktifan
    data/master/duplikat.csv             # kode ganda dalam satu snapshot
    data/master/master.jsonl
    data/master/master.sqlite
    data/master/coverage-manifest.json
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
# aktif di snapshot terbaru sekaligus tercantum di penonaktifan dokumen yang sama
# (kontradiksi di sumber, mis. 13 kode 3.29.05 di Kepmendagri 900.1-861/2026).
# Rule engine memberi WARNING sampai BPKAD memutuskan.
CONFLICT = "konflik"

# nama berkas ringkas per seksi (dipakai juga oleh tools/extract_lampiran.py)
SECTION_SUFFIX = {
    "C": "C",
    "G": "G",
    "H": "H",
    "J": "J",
    "PENONAKTIFAN_C": "PC",
    "PENONAKTIFAN_G": "PG",
    "PENONAKTIFAN_H": "PH",
    "PENONAKTIFAN_J": "PJ",
    "PENONAKTIFAN_K": "PK",
}


def raw_path(short, section):
    suffix = SECTION_SUFFIX.get(section, section)
    return os.path.join(RAW, f"{short}-{suffix}.csv")


def load_manifest(path=MANIFEST):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def read_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def norm_kode(k):
    return (k or "").strip().upper()


def is_wildcard(k):
    return "X" in k


def norm_uraian(text):
    """Normalisasi ringan untuk mendeteksi kode yang hanya berubah nomor."""
    return re.sub(r"[^a-z0-9]+", " ", (text or "").lower()).strip()


def version_docs(manifest):
    docs = [d for d in manifest["documents"] if any(s["id"] == "C" for s in d["sections"])]
    return sorted(docs, key=lambda d: d["ditetapkan"])


def load_snapshot(doc):
    """Ambil baris subkegiatan dari CSV; catat kode ganda."""
    rows = read_csv(raw_path(doc["short"], "C"))
    snap, dups = {}, []
    for r in rows:
        if r.get("level") != "subkegiatan":
            continue
        k = norm_kode(r.get("kode"))
        if not k:
            continue
        if k in snap:
            dups.append({"versi": doc["id"], "short": doc["short"], "kode": k,
                         "halaman": r.get("page"), "uraian": r.get("uraian"),
                         "halaman_pertama": snap[k].get("page"),
                         "uraian_pertama": snap[k].get("uraian")})
            # pertahankan baris dengan uraian lebih lengkap
            if len(r.get("uraian", "")) > len(snap[k].get("uraian", "")):
                snap[k] = r
        else:
            snap[k] = r
    return snap, dups


def load_penonaktifan(doc, section):
    rows = read_csv(raw_path(doc["short"], section))
    out = {}
    for r in rows:
        if r.get("level") != "subkegiatan":
            continue
        k = norm_kode(r.get("kode"))
        if k:
            out[k] = r
    return out


def field(r, name, default=""):
    return (r.get(name) or default).strip()


def build(manifest, out_dir):
    docs = version_docs(manifest)
    if not docs:
        raise SystemExit("tidak ada dokumen dengan seksi C")
    years = [d["short"] for d in docs]
    snaps, all_dups = {}, []
    for d in docs:
        snaps[d["short"]], dups = load_snapshot(d)
        all_dups.extend(dups)

    pen_c = {d["short"]: load_penonaktifan(d, "PENONAKTIFAN_C") for d in docs}
    latest = docs[-1]["short"]

    # indeks uraian -> kode, untuk mendeteksi penggantian nomor tanpa entri
    # penonaktifan eksplisit (mis. kegiatan 2.02 -> 2.01).
    uraian_index = {}
    for y, snap in snaps.items():
        idx = {}
        for k, r in snap.items():
            u = norm_uraian(field(r, "uraian"))
            if u:
                idx.setdefault(u, []).append(k)
        uraian_index[y] = idx

    # ---------------------------------------------------------- validasi snapshot
    checks = {"transitions": [], "latest": latest}
    for prev, cur in zip(docs, docs[1:]):
        a, b = set(snaps[prev["short"]]), set(snaps[cur["short"]])
        absent = a - b
        covered = absent & set(pen_c[cur["short"]])
        conflict = b & set(pen_c[cur["short"]])
        checks["transitions"].append({
            "dari": prev["short"], "ke": cur["short"],
            "kode_dari": len(a), "kode_ke": len(b),
            "hilang": len(absent),
            "hilang_ada_di_penonaktifan": len(covered),
            "cakupan_penonaktifan": round(len(covered) / len(absent), 4) if absent else None,
            "kode_baru": len(b - a),
            "konflik_aktif_dan_nonaktif": len(conflict),
            "contoh_hilang_tanpa_bukti": sorted(absent - covered)[:10],
        })

    # ---------------------------------------------------------- konsolidasi
    all_codes = set()
    for s in snaps.values():
        all_codes |= set(s)
    # kode yang hanya muncul di penonaktifan (sebelum 2021)
    for y, rows in pen_c.items():
        all_codes |= set(rows)

    master, history, pen_rows = [], [], []
    for k in sorted(all_codes):
        present = [y for y in years if k in snaps[y]]
        active = k in snaps[latest]
        last = present[-1] if present else None
        row = snaps[last][k] if last else None

        # riwayat
        for y in present:
            r = snaps[y][k]
            history.append({
                "kode": k, "versi": next(d for d in docs if d["short"] == y)["id"],
                "short": y, "level": field(r, "level"),
                "uraian": field(r, "uraian"), "kinerja": field(r, "kinerja"),
                "indikator": field(r, "indikator"), "satuan": field(r, "satuan"),
                "halaman": field(r, "page"), "confidence": field(r, "confidence"),
            })

        # kode yang hilang: cari penonaktifan pertama setelah versi terakhir
        nonaktif_sejak = ""
        nonaktif_halaman = ""
        nonaktif_dokumen = ""
        bukti = ""
        kode_pengganti = ""
        if present and not active:
            idx = years.index(last)
            for y in years[idx + 1:]:
                if k in pen_c[y]:
                    nonaktif_sejak = next(d for d in docs if d["short"] == y)["ditetapkan"]
                    nonaktif_halaman = field(pen_c[y][k], "page")
                    nonaktif_dokumen = next(d for d in docs if d["short"] == y)["id"]
                    bukti = "penonaktifan"
                    break
            if not bukti:
                y = years[idx + 1]
                nonaktif_sejak = next(d for d in docs if d["short"] == y)["ditetapkan"]
                nonaktif_dokumen = next(d for d in docs if d["short"] == y)["id"]
                bukti = "tidak_tercantum_snapshot_berikut"
                # apakah kode yang sama uraiannya muncul dengan nomor baru?
                u = norm_uraian(field(row, "uraian")) if row else ""
                cands = [c for c in uraian_index.get(y, {}).get(u, []) if c != k]
                if cands:
                    kode_pengganti = sorted(cands)[0]
        elif not present:
            # hanya ada di daftar penonaktifan
            for y in years:
                if k in pen_c[y]:
                    nonaktif_sejak = next(d for d in docs if d["short"] == y)["ditetapkan"]
                    nonaktif_halaman = field(pen_c[y][k], "page")
                    nonaktif_dokumen = next(d for d in docs if d["short"] == y)["id"]
                    bukti = "penonaktifan"
                    break

        for y in years:
            if k in pen_c[y] and (not present or y > last):
                r = pen_c[y][k]
                pen_rows.append({
                    "kode": k, "versi": next(d for d in docs if d["short"] == y)["id"],
                    "short": y, "uraian": field(r, "uraian"),
                    "halaman": field(r, "page"), "confidence": field(r, "confidence"),
                })

        base = row or (pen_c.get(last, {}).get(k) if last else None)
        if base is None:
            # ambil dari penonaktifan mana pun
            for y in years:
                if k in pen_c[y]:
                    base = pen_c[y][k]
                    break
        if base is None:
            continue

        catatan = []
        if is_wildcard(k):
            catatan.append("kode wildcard X/XX (berlaku lintas urusan/bidang)")
        if k in all_dups:
            catatan.append("kode ganda dalam sumber")
        if not (field(base, "kinerja") or field(base, "indikator") or field(base, "satuan")):
            if active:
                catatan.append("kinerja/indikator/satuan kosong di sumber")
        if bukti == "tidak_tercantum_snapshot_berikut":
            catatan.append("nonaktif tanpa entri penonaktifan eksplisit")
        if field(base, "kode_lama"):
            catatan.append(f"menggantikan kode {field(base, 'kode_lama')}")
        if kode_pengganti:
            catatan.append(f"kemungkinan diganti kode {kode_pengganti} (uraian identik)")
        konflik = active and latest in pen_c and k in pen_c[latest]
        if konflik:
            catatan.append(f"konflik sumber: aktif di snapshot {latest} tetapi tercantum di PENONAKTIFAN_C {latest}")
            nonaktif_halaman = field(pen_c[latest][k], "page")

        status = CONFLICT if konflik else (ACTIVE if active else INACTIVE)
        versi = next((d for d in docs if d["short"] == last), docs[-1])
        master.append({
            "kind": "subkegiatan",
            "kode": k,
            "level": field(base, "level", "subkegiatan"),
            "uraian": field(base, "uraian"),
            "kinerja": field(base, "kinerja"),
            "indikator": field(base, "indikator"),
            "satuan": field(base, "satuan"),
            "status": status,
            "versi_regulasi": versi["id"] if active else (nonaktif_dokumen or versi["id"]),
            "versi_terakhir_aktif": versi["id"],
            "berlaku_mulai": next(d for d in docs if d["short"] == (present[0] if present else last))["ditetapkan"] if present else "",
            "berlaku_sampai": "" if active else nonaktif_sejak,
            "sumber_dokumen": versi["id"],
            "sumber_halaman": field(base, "page"),
            "halaman_penonaktifan": nonaktif_halaman,
            "bukti_status": bukti if not active else "snapshot_terakhir",
            "kode_lama": field(base, "kode_lama"),
            "kode_pengganti": kode_pengganti,
            "wildcard": 1 if is_wildcard(k) else 0,
            "confidence": field(base, "confidence", "0.95"),
            "status_validasi": "provisional",
            "verified_by": "",
            "verified_at": "",
            "catatan": "; ".join(catatan),
        })

    # ---------------------------------------------------------- tulis keluaran
    os.makedirs(out_dir, exist_ok=True)
    master_fields = list(master[0].keys()) if master else []
    write_csv(os.path.join(out_dir, "subkegiatan.csv"), master, master_fields)
    write_csv(os.path.join(out_dir, "subkegiatan_history.csv"), history,
              ["kode", "versi", "short", "level", "uraian", "kinerja", "indikator",
               "satuan", "halaman", "confidence"])
    write_csv(os.path.join(out_dir, "penonaktifan.csv"), pen_rows,
              ["kode", "versi", "short", "uraian", "halaman", "confidence"])
    write_csv(os.path.join(out_dir, "duplikat.csv"), all_dups,
              ["versi", "short", "kode", "halaman", "uraian", "halaman_pertama", "uraian_pertama"])
    with open(os.path.join(out_dir, "master.jsonl"), "w", encoding="utf-8") as f:
        for r in master:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")

    write_sqlite(os.path.join(out_dir, "master.sqlite"), master, history, pen_rows, all_dups)

    hierarki, hier_check = build_hierarki(docs, master)
    write_csv(os.path.join(out_dir, "hierarki.csv"), hierarki, HIER_FIELDS)
    write_sqlite_hierarki(os.path.join(out_dir, "master.sqlite"), hierarki)

    counts = Counter(r["status"] for r in master)
    cov = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "dokumen": [
            {"versi": d["id"], "short": d["short"], "ditetapkan": d["ditetapkan"],
             "halaman_C": next(s["pages"] for s in d["sections"] if s["id"] == "C"),
             "subkegiatan": len(snaps[d["short"]]),
             "penonaktifan_C": len(pen_c[d["short"]])}
            for d in docs
        ],
        "master": {
            "total": len(master), "aktif": counts.get(ACTIVE, 0),
            "nonaktif": counts.get(INACTIVE, 0),
            "konflik": counts.get(CONFLICT, 0),
            "wildcard": sum(1 for r in master if r["wildcard"]),
            "tanpa_bukti_penonaktifan": sum(1 for r in master if r["bukti_status"] == "tidak_tercantum_snapshot_berikut"),
            "kode_ganda": len(all_dups),
        },
        "validasi_snapshot": checks,
        "hierarki": hier_check,
    }
    with open(os.path.join(out_dir, "coverage-manifest.json"), "w", encoding="utf-8") as f:
        json.dump(cov, f, ensure_ascii=False, indent=2)
    return cov


HIER_LEVELS = ("urusan", "bidang", "program", "kegiatan")

HIER_FIELDS = ["kode", "level", "uraian", "induk", "status", "versi_terakhir_aktif",
               "berlaku_mulai", "berlaku_sampai", "sumber_dokumen", "sumber_halaman",
               "wildcard", "confidence", "status_validasi", "catatan"]


def parent_kode(kode):
    """Induk satu level di atas: sub kegiatan -> kegiatan -> program -> bidang -> urusan."""
    parts = kode.split(".")
    if len(parts) == 6:      # u.bb.pp.k.kk.ssss
        return ".".join(parts[:5])
    if len(parts) in (4, 5):  # kegiatan u.bb.pp.k(.kk)
        return ".".join(parts[:3])
    if len(parts) in (2, 3):
        return ".".join(parts[:-1])
    return ""


def build_hierarki(docs, master):
    """Master urusan/bidang/program/kegiatan dari snapshot C.

    Kolom kinerja/indikator/satuan pada baris ini tidak dipakai: sel nama
    membentang semua kolom sehingga isinya hanya potongan nama.
    """
    years = [d["short"] for d in docs]
    latest = years[-1]
    snaps = {}
    for d in docs:
        rows = {}
        for r in read_csv(raw_path(d["short"], "C")):
            if r.get("level") not in HIER_LEVELS:
                continue
            k = norm_kode(r.get("kode"))
            if k and (k not in rows or len(field(r, "uraian")) > len(field(rows[k], "uraian"))):
                rows[k] = r
        snaps[d["short"]] = rows

    out = []
    all_codes = set().union(*[set(s) for s in snaps.values()])
    for k in sorted(all_codes):
        present = [y for y in years if k in snaps[y]]
        last = present[-1]
        r = snaps[last][k]
        aktif = latest in present
        sampai = ""
        if not aktif:
            sampai = next(d for d in docs if d["short"] == years[years.index(last) + 1])["ditetapkan"]
        catatan = []
        uraian_set = {norm_uraian(field(snaps[y][k], "uraian")) for y in present}
        if len(uraian_set) > 1:
            catatan.append("nomenklatur berubah antar versi (lihat raw C)")
        if not aktif:
            catatan.append("tidak tercantum pada snapshot terbaru")
        last_doc = next(d for d in docs if d["short"] == last)
        out.append({
            "kode": k, "level": field(r, "level"), "uraian": field(r, "uraian"),
            "induk": parent_kode(k), "status": ACTIVE if aktif else INACTIVE,
            "versi_terakhir_aktif": last_doc["id"],
            "berlaku_mulai": next(d for d in docs if d["short"] == present[0])["ditetapkan"],
            "berlaku_sampai": sampai, "sumber_dokumen": last_doc["id"],
            "sumber_halaman": field(r, "page"), "wildcard": 1 if is_wildcard(k) else 0,
            "confidence": field(r, "confidence", "0.95"), "status_validasi": "provisional",
            "catatan": "; ".join(catatan),
        })

    # integritas: setiap kode aktif harus punya induk aktif
    aktif_hier = {r["kode"] for r in out if r["status"] == ACTIVE}
    yatim = [r["kode"] for r in master + out
             if r["status"] == ACTIVE and parent_kode(r["kode"])
             and parent_kode(r["kode"]) not in aktif_hier]
    check = {
        "total": len(out),
        "per_level": {f"{lv}_{st}": n for (lv, st), n in
                      Counter((r["level"], r["status"]) for r in out).items()},
        "kode_aktif_tanpa_induk_aktif": len(yatim),
        "contoh_tanpa_induk": sorted(yatim)[:20],
    }
    return out, check


def write_sqlite_hierarki(path, rows):
    con = sqlite3.connect(path)
    cur = con.cursor()
    cur.execute("DROP TABLE IF EXISTS master_hierarki")
    cur.execute("CREATE TABLE master_hierarki (" +
                ", ".join(f"{f} TEXT" for f in HIER_FIELDS) + ")")
    cur.execute("CREATE INDEX idx_hierarki_kode ON master_hierarki(kode)")
    cur.executemany(
        f"INSERT INTO master_hierarki VALUES ({','.join('?' * len(HIER_FIELDS))})",
        [[r.get(f) for f in HIER_FIELDS] for r in rows])
    con.commit()
    con.close()


def write_csv(path, rows, fields):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in fields})


def write_sqlite(path, master, history, pen_rows, dups):
    if os.path.exists(path):
        os.remove(path)
    con = sqlite3.connect(path)
    cur = con.cursor()
    cur.execute("""
        CREATE TABLE master_subkegiatan (
            kode TEXT PRIMARY KEY,
            level TEXT,
            uraian TEXT,
            kinerja TEXT,
            indikator TEXT,
            satuan TEXT,
            status TEXT,
            versi_regulasi TEXT,
            versi_terakhir_aktif TEXT,
            berlaku_mulai TEXT,
            berlaku_sampai TEXT,
            sumber_dokumen TEXT,
            sumber_halaman INTEGER,
            halaman_penonaktifan INTEGER,
            bukti_status TEXT,
            kode_lama TEXT,
            kode_pengganti TEXT,
            wildcard INTEGER,
            confidence REAL,
            status_validasi TEXT,
            verified_by TEXT,
            verified_at TEXT,
            catatan TEXT
        )
    """)
    cur.execute("CREATE INDEX idx_master_status ON master_subkegiatan(status)")
    cur.execute("CREATE INDEX idx_master_uraian ON master_subkegiatan(uraian)")
    cur.executemany(
        "INSERT INTO master_subkegiatan VALUES (" + ",".join("?" * 23) + ")",
        [[r.get(k) for k in [
            "kode", "level", "uraian", "kinerja", "indikator", "satuan", "status",
            "versi_regulasi", "versi_terakhir_aktif", "berlaku_mulai", "berlaku_sampai",
            "sumber_dokumen", "sumber_halaman", "halaman_penonaktifan", "bukti_status",
            "kode_lama", "kode_pengganti", "wildcard", "confidence", "status_validasi", "verified_by",
            "verified_at", "catatan"]] for r in master],
    )
    cur.execute("""
        CREATE TABLE subkegiatan_history (
            kode TEXT, versi TEXT, short TEXT, level TEXT, uraian TEXT,
            kinerja TEXT, indikator TEXT, satuan TEXT, halaman INTEGER, confidence REAL
        )
    """)
    cur.executemany(
        "INSERT INTO subkegiatan_history VALUES (?,?,?,?,?,?,?,?,?,?)",
        [[h.get(k) for k in ["kode", "versi", "short", "level", "uraian", "kinerja",
                             "indikator", "satuan", "halaman", "confidence"]] for h in history],
    )
    cur.execute("CREATE TABLE penonaktifan (kode TEXT, versi TEXT, short TEXT, uraian TEXT, halaman INTEGER, confidence REAL)")
    cur.executemany(
        "INSERT INTO penonaktifan VALUES (?,?,?,?,?,?)",
        [[p.get(k) for k in ["kode", "versi", "short", "uraian", "halaman", "confidence"]] for p in pen_rows],
    )
    cur.execute("CREATE TABLE duplikat (versi TEXT, short TEXT, kode TEXT, halaman INTEGER, uraian TEXT, halaman_pertama INTEGER, uraian_pertama TEXT)")
    cur.executemany(
        "INSERT INTO duplikat VALUES (?,?,?,?,?,?,?)",
        [[d.get(k) for k in ["versi", "short", "kode", "halaman", "uraian", "halaman_pertama", "uraian_pertama"]] for d in dups],
    )
    con.commit()
    con.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=OUT)
    args = ap.parse_args()
    cov = build(load_manifest(), args.out)
    print(json.dumps(cov["master"], ensure_ascii=False, indent=2))
    for t in cov["validasi_snapshot"]["transitions"]:
        print(f"{t['dari']}->{t['ke']}: {t['kode_dari']} -> {t['kode_ke']} "
              f"(hilang {t['hilang']}, bukti penonaktifan {t['hilang_ada_di_penonaktifan']}, "
              f"cakupan {t['cakupan_penonaktifan']}, konflik {t['konflik_aktif_dan_nonaktif']})")


if __name__ == "__main__":
    main()
