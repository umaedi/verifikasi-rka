#!/usr/bin/env python3
"""
Ekstraktor tabel master Kepmendagri (klasifikasi/kodefikasi/nomenklatur).

Membaca PDF asli per rentang halaman (tanpa split), memakai koordinat kata
untuk memisahkan kolom: KODE | NOMENKLATUR | KINERJA | INDIKATOR | SATUAN.

Pemakaian:
    python3 tools/extract_master.py probe --doc 2026 --pages 1831-1835
    python3 tools/extract_master.py extract --doc 2026 --section C --out data/raw/2026-C.csv
"""
import argparse
import csv
import json
import os
import re
import sys

import pdfplumber

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(ROOT, "data", "manifest", "scope.json")

CODE_RE = re.compile(r"^\d{1,2}(?:\.\d{1,2}){0,5}$")
TOKEN_RE = re.compile(r"[Xx]+|\d+(?:\.\d+)?")
OLD_CODE_RE = re.compile(r"^\s*(\d+\.\d{2}\.\d{2}\.\d\.\d{2}\.\d{4})\s+")


# ---------------------------------------------------------------- utilities
def load_manifest(path=MANIFEST):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def doc_path(rel):
    return os.path.join(ROOT, rel)


def cluster(values, tol=1.5):
    out = []
    for v in sorted(values):
        if out and abs(v - out[-1][-1]) <= tol:
            out[-1].append(v)
        else:
            out.append([v])
    return [sum(g) / len(g) for g in out]


def h_strokes(page):
    """Garis horizontal tabel (dari lines maupun rect tipis)."""
    out = []
    for st in list(page.lines) + list(page.rects):
        w = st["x1"] - st["x0"]
        h = st["bottom"] - st["top"]
        if h < 1.6 and w > 0.4 * page.width:
            out.append((round(st["top"], 2), round(st["bottom"], 2)))
    return sorted(set(out))


def v_strokes(page):
    """Posisi x garis vertikal tabel (dari lines maupun rect tipis)."""
    out = []
    for st in list(page.lines) + list(page.rects):
        w = st["x1"] - st["x0"]
        h = st["bottom"] - st["top"]
        if w < 1.6 and h > 20:
            out.append(st["x0"])
    return cluster(out, 1.5)


def col_bounds_from_lines(page):
    """Batas 6 kolom dari garis vertikal (berlaku untuk semua dokumen)."""
    xs = v_strokes(page)
    if len(xs) < 6:
        return None
    # sub-kolom kode berjarak < 50 pt; batas kolom sebenarnya berjarak jauh
    bounds = [xs[0]]
    for a, b in zip(xs, xs[1:]):
        if b - a > 50:
            bounds.append(a)
    bounds.append(xs[-1])
    out = []
    for v in bounds:
        if not out or v - out[-1] > 1.0:
            out.append(v)
    if len(out) != 6:
        return None
    return out


def col_bounds_from_header(page):
    """Batas kolom dari kata header (dokumen 2021 tanpa garis)."""
    names = {"NOMENKLATUR": None, "KINERJA": None, "INDIKATOR": None, "SATUAN": None}
    for w in page.extract_words():
        if w["top"] > 260:
            continue
        t = w["text"].upper()
        if t in names and names[t] is None:
            names[t] = w["x0"]
    if any(v is None for v in names.values()):
        return None
    left = min(w["x0"] for w in page.extract_words() if w["top"] <= 260) - 5
    bounds = [left, names["NOMENKLATUR"] - 5, names["KINERJA"] - 5,
              names["INDIKATOR"] - 5, names["SATUAN"] - 5, page.width - 5]
    # pastikan naik
    for i in range(1, len(bounds)):
        if bounds[i] <= bounds[i - 1]:
            return None
    return bounds


def header_bottom(page, bounds):
    """Batas bawah header: garis horizontal terakhir sebelum baris kode pertama.

    Versi lama memakai ambang tetap 150 pt dan melewatkan baris pertama pada
    halaman lanjutan yang headernya lebih pendek (mis. penonaktifan 2025).
    """
    hs = sorted({top for top, _ in h_strokes(page)})
    # kumpulkan teks kolom kode per baris visual
    lines = {}
    for c in page.chars:
        if c["text"].strip() and bounds[0] <= c["x0"] < bounds[1]:
            lines.setdefault(round(c["top"], 1), []).append(c["text"])
    first = None
    for top in sorted(lines):
        if top < 80:  # nomor halaman
            continue
        raw = "".join(lines[top])
        if re.search(r"\d", raw) and parse_kode(raw):
            first = top
            break
    if first is not None:
        below = [h for h in hs if h < first - 0.3]
        if below:
            return max(below) + 0.5
        return max(80.0, first - 8)

    # fallback: garis pertama yang diikuti teks kolom uraian
    uraian = [c for c in page.chars if c["text"].strip() and c["x0"] >= bounds[1]]
    for top, bot in h_strokes(page):
        if top < 80:
            continue
        if any(top < c["top"] <= top + 15 for c in uraian):
            return bot + 0.5
    cand = [c["top"] for c in uraian if c["top"] > 80]
    return (min(cand) - 8) if cand else 80.0


# ---------------------------------------------------------------- extraction
def chars_to_words(chars, gap_tol=2.0):
    chars = sorted(chars, key=lambda c: c["x0"])
    words, cur = [], []
    for c in chars:
        if cur and c["x0"] - cur[-1]["x1"] > gap_tol:
            words.append(cur)
            cur = []
        cur.append(c)
    if cur:
        words.append(cur)
    out = []
    for w in words:
        out.append({
            "text": "".join(c["text"] for c in w),
            "x0": w[0]["x0"], "x1": w[-1]["x1"],
            "top": min(c["top"] for c in w), "bottom": max(c["bottom"] for c in w),
        })
    return out


def visual_lines(page, top_min, gap_tol=2.0):
    chars = [c for c in page.chars if c["text"].strip() and c["top"] > top_min]
    chars.sort(key=lambda c: (round(c["top"], 1), c["x0"]))
    lines = []
    for c in chars:
        if lines and abs(c["top"] - lines[-1]["top"]) <= 2.5:
            lines[-1]["chars"].append(c)
        else:
            lines.append({"top": c["top"], "chars": [c]})
    for ln in lines:
        ln["w"] = chars_to_words(ln["chars"], gap_tol)
    return lines


def group_rows(lines, gap):
    rows, cur = [], None
    for ln in lines:
        top = min(x["top"] for x in ln["w"])
        bot = max(x["bottom"] for x in ln["w"])
        if cur is not None and top - cur["bottom"] > gap:
            rows.append(cur)
            cur = None
        if cur is None:
            cur = {"top": top, "bottom": bot, "lines": []}
        cur["lines"].append(ln)
        cur["bottom"] = max(cur["bottom"], bot)
    if cur:
        rows.append(cur)
    return rows


def make_lines(chars, gap_tol=2.0):
    chars = sorted(chars, key=lambda c: (round(c["top"], 1), c["x0"]))
    lines = []
    for c in chars:
        if lines and abs(c["top"] - lines[-1]["top"]) <= 2.5:
            lines[-1]["chars"].append(c)
        else:
            lines.append({"top": c["top"], "chars": [c]})
    for ln in lines:
        ln["w"] = chars_to_words(ln["chars"], gap_tol)
    return lines


def char_gap_tolerance(page, top_min):
    """Toleransi jarak antar karakter: 2.0 utk dokumen 2021, 3.0 utk 2023-2026."""
    chars = [c for c in page.chars if c["text"].strip() and c["top"] > top_min]
    chars.sort(key=lambda c: (round(c["top"], 1), c["x0"]))
    gaps = []
    for a, c in zip(chars, chars[1:]):
        if abs(a["top"] - c["top"]) <= 1.5:
            g = c["x0"] - a["x1"]
            if 1.0 < g < 6.0:
                gaps.append(g)
    if not gaps:
        return 2.0
    gaps.sort()
    return 2.0 if gaps[len(gaps) // 2] < 3.0 else 3.0


def rows_from_strokes(page, bounds, top_min, gap_tol=2.0):
    """Potong halaman menjadi baris tabel memakai garis horizontal.

    Jauh lebih andal daripada pengelompokan jarak teks, terutama pada dokumen
    2021 yang rapat (banyak baris hanya beda ~5 pt) dan punya sel bergabung.
    """
    ys = [top_min]
    for a, _ in h_strokes(page):
        if a > top_min + 1:
            ys.append(a)
    ys.append(page.height)
    edges = []
    for y in ys:
        if not edges or y - edges[-1] > 1.0:
            edges.append(y)

    rows = []
    for y0, y1 in zip(edges, edges[1:]):
        if y1 - y0 < 3:
            continue
        chars = [c for c in page.chars
                 if c["text"].strip() and y0 <= (c["top"] + c["bottom"]) / 2 < y1]
        if not chars:
            continue
        rows.append({
            "top": min(c["top"] for c in chars),
            "bottom": max(c["bottom"] for c in chars),
            "lines": make_lines(chars, gap_tol),
        })
    return rows


def cells_for_row(row, bounds, gap_tol=2.0):
    """Susun teks per kolom memakai karakter (agar kata yang menempel antar sel terpisah)."""
    names = ["kode", "uraian", "kinerja", "indikator", "satuan"]
    cells = {n: [] for n in names}
    for line in row["lines"]:
        per = {n: [] for n in names}
        for c in sorted(line["chars"], key=lambda c: c["x0"]):
            cx = c["x0"]
            for i, n in enumerate(names):
                if bounds[i] <= cx < bounds[i + 1]:
                    per[n].append(c)
                    break
        for n, cs in per.items():
            if not cs:
                continue
            txt, prev = "", None
            for c in cs:
                if prev is not None and c["x0"] - prev > gap_tol:
                    txt += " "
                txt += c["text"]
                prev = c["x1"]
            if txt.strip():
                cells[n].append(txt.strip())
    return {k: join_lines(v) for k, v in cells.items()}


def join_lines(parts):
    out = ""
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if out.endswith("-"):
            out += p
        elif out:
            out += " " + p
        else:
            out = p
    return out


def merged_text(row, bounds, gap_tol=2.0):
    """Teks gabungan satu baris program/kegiatan (sel membentang semua kolom)."""
    parts = []
    for line in row["lines"]:
        txt, prev = "", None
        for c in sorted(line["chars"], key=lambda c: c["x0"]):
            if c["x0"] < bounds[1]:
                continue
            if prev is not None and c["x0"] - prev > gap_tol:
                txt += " "
            txt += c["text"]
            prev = c["x1"]
        if txt.strip():
            parts.append(txt.strip())
    return join_lines(parts)


def line_has_code(line, bounds):
    cx = (bounds[0] + bounds[1]) / 2
    toks = [w["text"] for w in line["w"] if bounds[0] <= w["x0"] < bounds[1]]
    raw = " ".join(toks)
    return bool(re.search(r"\d", raw)) and bool(parse_kode(raw))


def split_cluster(row, bounds):
    """Pisahkan baris yang tergabung bila memuat lebih dari satu baris kode."""
    flags = [line_has_code(l, bounds) for l in row["lines"]]
    idxs = [i for i, f in enumerate(flags) if f]
    if len(idxs) <= 1:
        return [row]
    cuts = idxs[1:]
    parts, start = [], 0
    for c in cuts:
        parts.append(row["lines"][start:c])
        start = c
    parts.append(row["lines"][start:])
    out = []
    for part in parts:
        top = min(c["top"] for l in part for c in l["chars"])
        bot = max(c["bottom"] for l in part for c in l["chars"])
        out.append({"top": top, "bottom": bot, "lines": part})
    return out


def _pad(v, n):
    return v.zfill(n) if re.fullmatch(r"\d+", v) else v


def parse_kode(raw):
    """Parse kode 5 level dari format spasi (`2 16 03 2.02 0041`) maupun titik
    (`1.01.02.2.01.0002`). Mendukung placeholder X/XX dan pemisah koma (2023)."""
    s = (raw or "").replace(",", ".").strip()
    if not s:
        return None
    parts = [p.upper() for p in re.findall(r"[Xx]+|\d+", s)]
    if not 1 <= len(parts) <= 6:
        return None
    u = b = p_ = k = sub = ""
    if len(parts) == 6:
        u, b, p_, k1, k2, sub = parts
        level = "subkegiatan"
        k = f"{k1}.{k2}"
    elif len(parts) == 5:
        u, b, p_, k1, k2 = parts
        level = "kegiatan"
        k = f"{k1}.{k2}"
    elif len(parts) == 4:
        u, b, p_, k = parts
        level = "kegiatan"
    elif len(parts) == 3:
        u, b, p_ = parts
        level = "program"
    elif len(parts) == 2:
        u, b = parts
        level = "bidang"
    else:
        u = parts[0]
        level = "urusan"
    return {
        "level": level,
        "urusan": u,
        "bidang": _pad(b, 2) if b else "",
        "program": _pad(p_, 2) if p_ else "",
        "kegiatan": k,
        "sub": _pad(sub, 4) if sub else "",
    }


def normalize_kode(k):
    parts = [v for v in (k["urusan"], k["bidang"], k["program"],
                         k["kegiatan"], k["sub"]) if v]
    return ".".join(parts)


def detect_gap_tol(pdf, pages, sample=5):
    """Toleransi spasi kata per bagian, dari modus jarak antar karakter.

    Layout 2021 dan 2024-penonaktifan memakai spasi ~2 pt; 2023-2026 ~3.6 pt.
    """
    pages = list(pages)
    if len(pages) > sample:
        idx = [0, len(pages) // 4, len(pages) // 2, 3 * len(pages) // 4, len(pages) - 1]
        pages = [pages[i] for i in sorted(set(idx))]
    gaps = {}
    for p in pages:
        try:
            pg = pdf.pages[p - 1]
            b = col_bounds_from_lines(pg)
            if b is None:
                continue
            top = header_bottom(pg, b)
        except Exception:
            continue
        chars = [c for c in pg.chars if c["text"].strip() and c["top"] > top]
        chars.sort(key=lambda c: (round(c["top"], 1), c["x0"]))
        for a, c in zip(chars, chars[1:]):
            if abs(a["top"] - c["top"]) <= 1.5:
                g = c["x0"] - a["x1"]
                if 0.5 < g < 6.0:
                    k = round(g, 1)
                    gaps[k] = gaps.get(k, 0) + 1
    if not gaps:
        return 2.0
    mode = max(gaps.items(), key=lambda kv: kv[1])[0]
    return max(1.2, min(3.2, round(mode - 0.4, 1)))


def extract_page(page, page_no, gap, bounds=None, gap_tol=2.0):
    if bounds is None:
        bounds = col_bounds_from_lines(page) or col_bounds_from_header(page)
    if bounds is None:
        return [], {"page": page_no, "error": "columns_not_detected"}

    top = header_bottom(page, bounds)
    rows = rows_from_strokes(page, bounds, top, gap_tol)
    if not rows:
        lines = visual_lines(page, top, gap_tol)
        rows = group_rows(lines, gap)

    out = []
    for r in rows:
        for part in split_cluster(r, bounds):
            c = cells_for_row(part, bounds, gap_tol)
            kode_raw = c["kode"].strip()
            k = parse_kode(kode_raw) if kode_raw else None
            # buang baris header/noise
            if not k:
                if not c["uraian"] or c["uraian"].upper().startswith(("NOMENKLATUR", "KODE")):
                    continue
                out.append({**c, "level": "continuation", "kode": "", "page": page_no,
                            "top": part["top"], "confidence": 0.3})
                continue
            uraian = re.sub(r"\s+", " ", c["uraian"]).strip()
            if k["level"] in ("urusan", "bidang", "program", "kegiatan"):
                # sel gabungan: nama level di atas sub-kegiatan membentang melewati kolom
                uraian = re.sub(r"\s+", " ", merged_text(part, bounds, gap_tol)).strip()
            kode_lama = ""
            m = OLD_CODE_RE.match(uraian)
            if m:
                kode_lama = m.group(1)
                uraian = uraian[m.end():].strip()
            if not uraian:
                continue
            kinerja = re.sub(r"\s+", " ", c["kinerja"]).strip()
            indikator = re.sub(r"\s+", " ", c["indikator"]).strip()
            satuan = re.sub(r"\s+", " ", c["satuan"]).strip()
            conf = 0.95
            if k["level"] == "subkegiatan" and not (kinerja or indikator or satuan):
                conf = 0.6
            if kode_lama:
                conf = min(conf, 0.8)
            if "X" in k["urusan"] or "X" in k["bidang"]:
                conf = min(conf, 0.9)
            out.append({
                "page": page_no,
                "top": round(part["top"], 1),
                "level": k["level"],
                "kode": normalize_kode(k),
                "kode_lama": kode_lama,
                "urusan": k["urusan"],
                "bidang": k["bidang"],
                "program": k["program"],
                "kegiatan": k["kegiatan"],
                "sub": k["sub"],
                "uraian": uraian,
                "kinerja": kinerja,
                "indikator": indikator,
                "satuan": satuan,
                "confidence": conf,
            })
    return out, {"page": page_no, "rows": len(out), "bounds": [round(b, 1) for b in bounds]}


# ---------------------------------------------------------------- CLI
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


def cmd_probe(args):
    m = load_manifest()
    doc = get_doc(m, args.doc)
    path = doc_path(doc["file"])
    pages = list(parse_pages(args.pages))
    gap = args.gap or doc.get("row_gap", 8)
    with pdfplumber.open(path) as pdf:
        gap_tol = args.gap_tol or doc.get("gap_tol") or detect_gap_tol(pdf, pages)
        for p in pages:
            rows, meta = extract_page(pdf.pages[p - 1], p, gap, gap_tol=gap_tol)
            print(json.dumps(meta, ensure_ascii=False))
            for r in rows:
                print(f"  [{r['level']:13}] {r['kode']:22} | {r['uraian'][:70]}")
            print()


def cmd_extract(args):
    m = load_manifest()
    doc = get_doc(m, args.doc)
    path = doc_path(doc["file"])
    sec = next(s for s in doc["sections"] if s["id"] == args.section)
    pages = range(sec["pages"][0], sec["pages"][1] + 1)
    gap = args.gap or doc.get("row_gap", 8)
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    fields = ["doc", "page", "top", "level", "kode", "kode_lama", "urusan", "bidang", "program",
              "kegiatan", "sub", "uraian", "kinerja", "indikator", "satuan", "confidence"]
    n = 0
    with pdfplumber.open(path) as pdf, open(args.out, "w", newline="", encoding="utf-8") as f:
        gap_tol = args.gap_tol or doc.get("gap_tol") or detect_gap_tol(pdf, pages)
        print(f"gap_tol={gap_tol}", file=sys.stderr)
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        for p in pages:
            rows, _ = extract_page(pdf.pages[p - 1], p, gap, gap_tol=gap_tol)
            for r in rows:
                r["doc"] = doc["id"]
                w.writerow({k: r.get(k, "") for k in fields})
                n += 1
            if p % 100 == 0:
                print(f"  ... halaman {p}, {n} baris", file=sys.stderr)
    print(f"selesai: {n} baris -> {args.out}", file=sys.stderr)


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)

    p1 = sub.add_parser("probe")
    p1.add_argument("--doc", required=True)
    p1.add_argument("--pages", required=True)
    p1.add_argument("--gap", type=float)
    p1.add_argument("--gap-tol", type=float, dest="gap_tol")
    p1.set_defaults(func=cmd_probe)

    p2 = sub.add_parser("extract")
    p2.add_argument("--doc", required=True)
    p2.add_argument("--section", required=True)
    p2.add_argument("--out", required=True)
    p2.add_argument("--gap", type=float)
    p2.add_argument("--gap-tol", type=float, dest="gap_tol")
    p2.set_defaults(func=cmd_extract)

    args = ap.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
