#!/usr/bin/env python3
"""
Ekstraktor lampiran G (organisasi), H (sumber pendanaan), dan J (rekening).

Berbeda dari seksi C, tabel ini tidak punya kolom kinerja/indikator/satuan:
- G: NO | URUSAN | KODE ORGANISASI (4 kolom) | XXXX | NOMENKLATUR
- H/J: KODE AKUN (6 kolom) | URAIAN AKUN (+ paragraf penjelasan)

Baris dikenali dari garis horizontal tabel; baris tanpa kode dianggap
lanjutan/penjelasan dari baris kode terakhir.

Pemakaian:
    python3 tools/extract_lampiran.py probe --doc 2021 --section H --pages 643
    python3 tools/extract_lampiran.py extract --doc 2026 --section J --out data/raw/2026-J.csv
    python3 tools/extract_lampiran.py sambung --doc 2021 --section J --csv data/raw/2021-J.csv
"""
import argparse
import csv
import json
import os
import re
import sys
from collections import Counter

import pdfplumber

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import extract_master as em  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

SECTION_SUFFIX = {
    "G": "G", "H": "H", "J": "J",
    "PENONAKTIFAN_G": "PG", "PENONAKTIFAN_H": "PH",
    "PENONAKTIFAN_J": "PJ", "PENONAKTIFAN_K": "PK",
}

LEVEL_NAMES = {
    "H": ["kelompok", "jenis", "objek", "rincian_objek", "sub_rincian_objek", "kode"],
    "J": ["akun", "kelompok", "jenis", "objek", "rincian_objek", "sub_rincian_objek"],
    "PENONAKTIFAN_H": ["kelompok", "jenis", "objek", "rincian_objek",
                       "sub_rincian_objek", "kode"],
    "PENONAKTIFAN_K": ["akun", "kelompok", "jenis", "objek", "rincian_objek",
                       "sub_rincian_objek"],
}

FIELDS = ["doc", "page", "top", "section", "level", "kode", "kode_1", "kode_2",
          "kode_3", "kode_4", "kode_5", "kode_6", "urusan", "flag", "uraian",
          "keterangan", "tahun", "confidence"]


# ------------------------------------------------------------------ helpers
def load_manifest(path=os.path.join(ROOT, "data", "manifest", "scope.json")):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def get_doc(manifest, key):
    for d in manifest["documents"]:
        if key in (d["id"], d["short"]):
            return d
    raise SystemExit(f"dokumen tidak dikenal: {key}")


def parse_pages(spec):
    if "-" in spec:
        a, b = spec.split("-")
        return range(int(a), int(b) + 1)
    return [int(spec)]


def gap_tolerance(pdf, pages, sample=4):
    """Modus jarak antar karakter -> toleransi spasi kata."""
    pages = list(pages)
    if len(pages) > sample:
        idx = [0, len(pages) // 3, 2 * len(pages) // 3, len(pages) - 1]
        pages = [pages[i] for i in sorted(set(idx))]
    gaps = Counter()
    for p in pages:
        try:
            pg = pdf.pages[p - 1]
        except Exception:
            continue
        chars = [c for c in pg.chars if c["text"].strip() and c["top"] > 60]
        chars.sort(key=lambda c: (round(c["top"], 1), c["x0"]))
        for a, c in zip(chars, chars[1:]):
            if abs(a["top"] - c["top"]) <= 1.5:
                g = c["x0"] - a["x1"]
                if 0.5 < g < 6.0:
                    gaps[round(g, 1)] += 1
    if not gaps:
        return 2.0
    mode = gaps.most_common(1)[0][0]
    return max(1.2, min(3.2, round(mode - 0.4, 1)))


def h_edges(page):
    ys = [60.0]
    ys += [top for top, _ in em.h_strokes(page) if top > 61]
    ys.append(page.height)
    edges = []
    for y in ys:
        if not edges or y - edges[-1] > 1.0:
            edges.append(y)
    return edges


def bands(page, gap_tol):
    out = []
    edges = h_edges(page)
    for y0, y1 in zip(edges, edges[1:]):
        if y1 - y0 < 3:
            continue
        chars = [c for c in page.chars
                 if c["text"].strip() and y0 <= (c["top"] + c["bottom"]) / 2 < y1]
        if not chars:
            continue
        out.append({"top": min(c["top"] for c in chars),
                    "bottom": max(c["bottom"] for c in chars),
                    "lines": em.make_lines(chars, gap_tol)})
    return out


def cell_text(part, lo, hi, gap_tol):
    parts = []
    for line in part["lines"]:
        txt, prev = "", None
        for c in sorted(line["chars"], key=lambda c: c["x0"]):
            cx = (c["x0"] + c["x1"]) / 2
            if lo <= cx < hi:
                if prev is not None and c["x0"] - prev > gap_tol:
                    txt += " "
                txt += c["text"]
                prev = c["x1"]
        if txt.strip():
            parts.append(txt.strip())
    return em.join_lines(parts)


def split_cluster(row, bounds, gap_tol):
    """Pisahkan satu pita yang memuat lebih dari satu baris kode."""
    n = len(bounds) - 1
    flags = []
    for line in row["lines"]:
        toks = []
        for i in range(n - 1):
            xs = [c for c in line["chars"]
                  if bounds[i] <= (c["x0"] + c["x1"]) / 2 < bounds[i + 1]]
            if xs:
                toks.append("".join(c["text"] for c in xs))
        flags.append(any(t.strip().isdigit() for t in toks))
    idxs = [i for i, f in enumerate(flags) if f]
    if len(idxs) <= 1:
        return [row]
    parts, start = [], 0
    for cut in idxs[1:]:
        parts.append(row["lines"][start:cut])
        start = cut
    parts.append(row["lines"][start:])
    out = []
    for part in parts:
        top = min(c["top"] for l in part for c in l["chars"])
        bot = max(c["bottom"] for l in part for c in l["chars"])
        out.append({"top": top, "bottom": bot, "lines": part})
    return out


def header_bottom(page, bounds):
    """Garis terakhir sebelum baris kode pertama (kolom kode = semua kecuali uraian)."""
    code_hi = bounds[-2]
    lines = {}
    for c in page.chars:
        if c["text"].strip() and bounds[0] <= c["x0"] < code_hi:
            lines.setdefault(round(c["top"], 1), []).append(c["text"])
    first = None
    for top in sorted(lines):
        # lewati nomor halaman (~30 pt) dan sisa teks halaman sebelumnya (top
        # negatif); ambang 80 lama membuang baris data pertama di halaman
        # lanjutan yang headernya pendek (mis. G 2024 hal. 1939, top 79.8)
        if top < 45:
            continue
        raw = "".join(lines[top])
        if re.search(r"\d", raw):
            first = top
            break
    hs = [top for top, _ in em.h_strokes(page)]
    if first is not None:
        below = [h for h in hs if h < first - 0.3]
        if below:
            return max(below) + 0.5
        return max(80.0, first - 8)
    return 80.0


# ------------------------------------------------------------------ extraction
def sambung_lanjutan(row, lead):
    """Teks di awal halaman sebelum kode pertama = lanjutan baris kode terakhir halaman sebelumnya.
    Keterangan yang sudah ada diteruskan; bila belum ada, keterangan dimulai dari "Digunakan ..."
    (teks sebelumnya adalah sisa uraian, yang tidak diubah). True bila keterangan bertambah."""
    lead = re.sub(r"\s+", " ", lead or "").strip()
    if not lead or row is None or lead in (row.get("keterangan") or ""):
        return False  # juga mencegah tambalan ganda bila sambung dijalankan ulang
    if row.get("keterangan"):
        row["keterangan"] = (row["keterangan"] + " " + lead).strip()
        return True
    m = re.search(r"\b[Dd]igu(?:n)?akan\b", lead)
    if not m:
        return False
    row["keterangan"] = lead[m.start():]
    return True


def extract_hj(page, section, page_no, bounds, gap_tol, uraian_idx=None, lead=None):
    """H/J: 6 kolom kode + kolom uraian (+ kolom tahun pada penonaktifan H 2025).
    lead (list): bila diberikan, diisi teks sebelum kode pertama halaman (lanjutan halaman sebelumnya)."""
    top = header_bottom(page, bounds)
    if uraian_idx is None:
        uraian_idx = len(bounds) - 2
    has_tahun = uraian_idx < len(bounds) - 2
    rows = []
    semua = bands(page, gap_tol)
    if lead is not None:
        # header_bottom = garis sebelum kode pertama, sehingga lanjutan halaman sebelumnya ikut
        # terlewati; ambil teks kolom uraian di antara pita header ("Uraian Akun") dan garis itu
        teks = lambda r: "".join(c["text"] for l in r["lines"] for c in l["chars"])  # noqa: E731
        kepala = next((r for r in semua if "UraianAkun" in teks(r).replace(" ", "")), None)
        if kepala is not None:
            for r in semua:
                if r["top"] > kepala["bottom"] and r["bottom"] <= top:
                    t = re.sub(r"\s+", " ", cell_text(r, bounds[uraian_idx], bounds[uraian_idx + 1], gap_tol)).strip()
                    if t:
                        lead.append(t)
    for r in semua:
        if r["bottom"] <= top:
            continue
        if r["top"] < top:
            # pita header ikut terbawa; ambil bagian di bawah header saja
            lines = [l for l in r["lines"]
                     if min(c["top"] for c in l["chars"]) >= top]
            if not lines:
                continue
            r = {"top": min(c["top"] for l in lines for c in l["chars"]),
                 "bottom": max(c["bottom"] for l in lines for c in l["chars"]),
                 "lines": lines}
        rows.append(r)

    names = LEVEL_NAMES.get(section, [f"level_{i}" for i in range(1, 7)])
    out, cur = [], None
    for r in rows:
        for part in split_cluster(r, bounds, gap_tol):
            toks = []
            for i in range(uraian_idx):
                # sebagian sel kode diawali petik (sisa format teks Excel), mis. '00001
                t = cell_text(part, bounds[i], bounds[i + 1], gap_tol).strip().lstrip("'")
                toks.append(t)
            # hanya token numerik yang dianggap bagian kode
            valid = [t for t in toks if re.fullmatch(r"\d{1,5}", t)]
            uraian = re.sub(r"\s+", " ",
                            cell_text(part, bounds[uraian_idx], bounds[uraian_idx + 1],
                                      gap_tol)).strip()
            if any(valid):
                kode = ".".join(valid)
                level_n = len(valid)
                cur = {
                    "page": page_no,
                    "top": round(part["top"], 1),
                    "section": section,
                    "level": names[level_n - 1] if level_n <= len(names) else f"level_{level_n}",
                    "kode": kode,
                    "urusan": "",
                    "flag": "",
                    "uraian": uraian,
                    "keterangan": "",
                    "tahun": "",
                    "confidence": 0.95 if uraian else 0.7,
                }
                if has_tahun:
                    cur["tahun"] = cell_text(part, bounds[uraian_idx + 1], bounds[uraian_idx + 2],
                                             gap_tol).strip()
                for i in range(6):
                    cur[f"kode_{i + 1}"] = valid[i] if i < len(valid) else ""
                out.append(cur)
            elif uraian and cur is not None:
                cur["keterangan"] = (cur["keterangan"] + " " + uraian).strip()
            elif uraian and lead is not None:
                lead.append(uraian)
    return out


def extract_g(page, section, page_no, bounds, gap_tol):
    """G: NO | URUSAN | KODE 1..4 | XXXX | NOMENKLATUR."""
    top = header_bottom(page, bounds)
    out, cur = [], None
    last_urusan = ""
    for r in bands(page, gap_tol):
        if r["bottom"] <= top:
            continue
        if r["top"] < top:
            continue
        toks = [cell_text(r, bounds[i], bounds[i + 1], gap_tol).strip()
                for i in range(2, min(6, len(bounds) - 1))]
        urusan = re.sub(r"\s+", " ", cell_text(r, bounds[1], bounds[2], gap_tol)).strip()
        if urusan:
            last_urusan = urusan
        flag = cell_text(r, bounds[6], bounds[7], gap_tol).strip() if len(bounds) >= 9 else ""
        uraian = re.sub(r"\s+", " ", cell_text(r, bounds[-2], bounds[-1], gap_tol)).strip()
        if any(toks):
            parts = []
            for t in toks:
                if not t:
                    continue
                t = t.replace("-", ".")
                if not re.fullmatch(r"[\d.]+", t):
                    t = ""
                parts.append(t)
            if not any(parts):
                continue
            kode = ".".join(parts)
            cur = {
                "page": page_no,
                "top": round(r["top"], 1),
                "section": section,
                "level": "organisasi",
                "kode": kode,
                "urusan": last_urusan,
                "flag": flag,
                "uraian": uraian,
                "keterangan": "",
                "tahun": "",
                "confidence": 0.95 if uraian else 0.7,
            }
            for i in range(6):
                cur[f"kode_{i + 1}"] = parts[i] if i < len(parts) else ""
            out.append(cur)
        elif uraian and cur is not None and not cur["uraian"]:
            cur["uraian"] = uraian
    return out


def extract_page(page, section, page_no, gap_tol, lead=None):
    bounds = em.v_strokes(page)
    if section == "G":
        if len(bounds) < 8:
            return [], {"page": page_no, "error": "columns_not_detected",
                        "bounds": [round(b, 1) for b in bounds]}
        rows = extract_g(page, section, page_no, bounds, gap_tol)
        return rows, {"page": page_no, "rows": len(rows),
                      "bounds": [round(b, 1) for b in bounds]}
    if len(bounds) < 7:
        return [], {"page": page_no, "error": "columns_not_detected",
                    "bounds": [round(b, 1) for b in bounds]}
    uraian_idx = len(bounds) - 2
    if section in ("PENONAKTIFAN_H", "PENONAKTIFAN_K") and len(bounds) >= 9:
        uraian_idx = len(bounds) - 3  # kolom terakhir: tahun penyusunan
    rows = extract_hj(page, section, page_no, bounds, gap_tol, uraian_idx=uraian_idx, lead=lead)
    return rows, {"page": page_no, "rows": len(rows),
                  "bounds": [round(b, 1) for b in bounds]}


# ------------------------------------------------------------------ CLI
def cmd_probe(args):
    m = load_manifest()
    doc = get_doc(m, args.doc)
    pages = list(parse_pages(args.pages))
    with pdfplumber.open(os.path.join(ROOT, doc["file"])) as pdf:
        gap_tol = args.gap_tol or 1.4
        print(f"gap_tol={gap_tol}", file=sys.stderr)
        for p in pages:
            rows, meta = extract_page(pdf.pages[p - 1], args.section, p, gap_tol)
            print(json.dumps(meta, ensure_ascii=False))
            for r in rows:
                print(f"  [{r['level']:18}] {r['kode']:26} | {r['uraian'][:70]}")
            print()


def cmd_extract(args):
    m = load_manifest()
    doc = get_doc(m, args.doc)
    sec = next((s for s in doc["sections"] if s["id"] == args.section), None)
    if sec is None:
        raise SystemExit(f"seksi {args.section} tidak ada di manifest {doc['short']}")
    pages = range(sec["pages"][0], sec["pages"][1] + 1)
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    n = 0
    with pdfplumber.open(os.path.join(ROOT, doc["file"])) as pdf, \
            open(args.out, "w", newline="", encoding="utf-8") as f:
        gap_tol = args.gap_tol or 1.4
        print(f"gap_tol={gap_tol}", file=sys.stderr)
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        tahan = None  # baris terakhir halaman sebelumnya; ditulis setelah lanjutannya terbaca
        for p in pages:
            lead = []
            rows, meta = extract_page(pdf.pages[p - 1], args.section, p, gap_tol, lead=lead)
            if meta.get("error"):
                print(f"  ! halaman {p}: {meta['error']}", file=sys.stderr)
                continue
            sambung_lanjutan(tahan, " ".join(lead))
            if rows:
                for r in ([tahan] if tahan else []) + rows[:-1]:
                    r["doc"] = doc["id"]
                    w.writerow({k: r.get(k, "") for k in FIELDS})
                    n += 1
                tahan = rows[-1]
            if p % 100 == 0:
                print(f"  ... halaman {p}, {n} baris", file=sys.stderr)
        if tahan:
            tahan["doc"] = doc["id"]
            w.writerow({k: tahan.get(k, "") for k in FIELDS})
            n += 1
    print(f"selesai: {n} baris -> {args.out}", file=sys.stderr)


def cmd_sambung(args):
    """Tambal CSV hasil extract lama: keterangan kode di dasar halaman yang berlanjut ke halaman
    berikutnya. Hanya halaman berikut dari kode yang keterangannya kosong/terpotong yang dibaca."""
    m = load_manifest()
    doc = get_doc(m, args.doc)
    with open(args.csv, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    terakhir = {}
    for r in rows:
        if r["kode"]:
            terakhir[int(r["page"])] = r  # urutan CSV = urutan halaman
    calon = {p: r for p, r in terakhir.items()
             if not r["keterangan"].rstrip().endswith((".", ")"))}
    n = 0
    with pdfplumber.open(os.path.join(ROOT, doc["file"])) as pdf:
        gap_tol = args.gap_tol or 1.4
        for p, r in sorted(calon.items()):
            if p >= len(pdf.pages):
                continue
            lead = []
            _, meta = extract_page(pdf.pages[p], args.section, p + 1, gap_tol, lead=lead)
            if not meta.get("error") and sambung_lanjutan(r, " ".join(lead)):
                n += 1
    with open(args.csv, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    print(f"{doc['short']} {args.section}: {len(calon)} kode di dasar halaman diperiksa, "
          f"{n} keterangan disambung -> {args.csv}", file=sys.stderr)


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)

    p1 = sub.add_parser("probe")
    p1.add_argument("--doc", required=True)
    p1.add_argument("--section", required=True)
    p1.add_argument("--pages", required=True)
    p1.add_argument("--gap-tol", type=float, dest="gap_tol")
    p1.set_defaults(func=cmd_probe)

    p2 = sub.add_parser("extract")
    p2.add_argument("--doc", required=True)
    p2.add_argument("--section", required=True)
    p2.add_argument("--out", required=True)
    p2.add_argument("--gap-tol", type=float, dest="gap_tol")
    p2.set_defaults(func=cmd_extract)

    p3 = sub.add_parser("sambung", help="tambal keterangan lintas halaman pada CSV hasil extract")
    p3.add_argument("--doc", required=True)
    p3.add_argument("--section", required=True)
    p3.add_argument("--csv", required=True)
    p3.add_argument("--gap-tol", type=float, dest="gap_tol")
    p3.set_defaults(func=cmd_sambung)

    args = ap.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
