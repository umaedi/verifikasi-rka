#!/usr/bin/env python3
"""
Membangun paket uji validasi master untuk BPKAD (FR-07c).

Sampel per bagian:
  - 100% baris confidence rendah / anomali (kode ganda, wildcard, catatan)
  - 100% baris dari dokumen penonaktifan terbaru
  - acak 2% (minimum 100 baris) per bagian

Keluaran di data/review/:
  paket-review.xlsx          # baris sampel + kolom penilaian BPKAD
  halaman-<section>.pdf      # bundel halaman sumber (nomor halaman asli)
  BACA-CARA-VALIDASI.txt     # petunjuk singkat
"""
import argparse
import csv
import json
import os
import random
import re
from collections import Counter, defaultdict

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation
from pypdf import PdfReader, PdfWriter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(ROOT, "data", "manifest", "scope.json")
MASTER = os.path.join(ROOT, "data", "master")
OUT = os.path.join(ROOT, "data", "review")

# master csv -> (label, penonaktifan terakhir)
SECTIONS = [
    ("subkegiatan.csv", "C", "Sub-kegiatan (kab/kota)", "kepmendagri-900.1-861-2026"),
    ("hierarki.csv", "C-hierarki", "Urusan/bidang/program/kegiatan (kab/kota)", None),
    ("organisasi.csv", "G", "Organisasi perangkat daerah", None),
    ("sumber_pendanaan.csv", "H", "Sumber pendanaan", "kepmendagri-900.1-2850-2025"),
    ("rekening.csv", "J", "Rekening anggaran/LRA", "kepmendagri-900.1-2850-2025"),
]

ANOMALI_KATA = ("ganda", "wildcard", "kosong", "tanpa entri penonaktifan",
                "menggantikan kode", "format lampiran G", "konflik")


def load_manifest():
    with open(MANIFEST, encoding="utf-8") as f:
        return json.load(f)


def read_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def is_anomali(row):
    try:
        conf = float(row.get("confidence") or 1)
    except ValueError:
        conf = 0.0
    if conf < 0.9:
        return True
    cat = (row.get("catatan") or "").lower()
    return any(k in cat for k in ANOMALI_KATA)


def pick_samples(rows, latest_pen_doc, seed=42, pct=0.02, minimum=100):
    chosen = {}

    def add(row, reason):
        key = (row.get("kode"), row.get("sumber_halaman"), row.get("versi_regulasi"))
        if key not in chosen:
            chosen[key] = dict(row, alasan_sampel=reason)

    for r in rows:
        if is_anomali(r):
            add(r, "anomali/confidence rendah")
        if latest_pen_doc and r.get("versi_regulasi") == latest_pen_doc \
                and r.get("halaman_penonaktifan"):
            add(r, "penonaktifan terbaru")

    remaining = [r for r in rows
                 if (r.get("kode"), r.get("sumber_halaman"), r.get("versi_regulasi"))
                 not in chosen]
    n = max(minimum, int(round(len(rows) * pct)))
    n = min(n, len(remaining))
    rng = random.Random(f"{seed}-{len(rows)}")
    for r in rng.sample(remaining, n):
        add(r, "acak 2%")
    return list(chosen.values())


def source_refs(row):
    """(doc_id, halaman) yang perlu disertakan untuk satu baris."""
    refs = []
    if row.get("sumber_dokumen") and row.get("sumber_halaman"):
        refs.append((row["sumber_dokumen"], int(float(row["sumber_halaman"]))))
    if row.get("halaman_penonaktifan") and row.get("versi_regulasi"):
        refs.append((row["versi_regulasi"], int(float(row["halaman_penonaktifan"]))))
    return refs


def build_pdf(manifest, rows, out_path, title):
    doc_files = {d["id"]: os.path.join(ROOT, d["file"]) for d in manifest["documents"]}
    grouped = defaultdict(list)
    for r in rows:
        for doc_id, page in source_refs(r):
            if doc_id in doc_files:
                grouped[doc_id].append(page)

    writer = PdfWriter()
    total = 0
    for doc_id in sorted(grouped):
        pages = sorted(set(p for p in grouped[doc_id] if p > 0))
        if not pages:
            continue
        reader = PdfReader(doc_files[doc_id])
        for p in pages:
            if p <= len(reader.pages):
                writer.add_page(reader.pages[p - 1])
                total += 1
    with open(out_path, "wb") as f:
        writer.write(f)
    return total


HEADERS = [
    ("kode", 22), ("uraian", 55), ("status", 10), ("versi_regulasi", 30),
    ("sumber_halaman", 10), ("halaman_penonaktifan", 12), ("confidence", 10),
    ("alasan_sampel", 28), ("penilaian_bpkad", 18), ("kode_koreksi", 20),
    ("uraian_koreksi", 40), ("catatan_verifikator", 40),
]


def write_sheet(ws, rows, title):
    ws.title = title
    ws.append([c[0] for c in HEADERS])
    for i, (name, width) in enumerate(HEADERS, start=1):
        ws.column_dimensions[ws.cell(row=1, column=i).column_letter].width = width
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1F4E78")
        cell.alignment = Alignment(vertical="center", wrap_text=True)

    for r in rows:
        ws.append([
            r.get("kode", ""), r.get("uraian", ""), r.get("status", ""),
            r.get("versi_regulasi", ""), r.get("sumber_halaman", ""),
            r.get("halaman_penonaktifan", ""), r.get("confidence", ""),
            r.get("alasan_sampel", ""), "", "", "", "",
        ])
    ws.freeze_panes = "A2"
    if rows:
        dv = DataValidation(type="list",
                            formula1='"Setuju,Tidak setuju,Perlu koreksi"',
                            allow_blank=True)
        ws.add_data_validation(dv)
        dv.add(f"I2:I{len(rows) + 1}")
        for row in ws.iter_rows(min_row=2, max_row=len(rows) + 1):
            for cell in row:
                cell.alignment = Alignment(vertical="top", wrap_text=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=OUT)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--skip-pdf", action="store_true")
    args = ap.parse_args()

    os.makedirs(args.out, exist_ok=True)
    manifest = load_manifest()
    wb = Workbook()
    ws = wb.active
    ws.title = "Ringkasan"
    ws.append(["Bagian", "Label", "Total baris", "Sampel", "Anomali",
               "Penonaktifan terbaru", "Acak"])
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1F4E78")

    summary = []
    for filename, section, label, latest_pen in SECTIONS:
        rows = read_csv(os.path.join(MASTER, filename))
        if not rows:
            print(f"lewati {section}: {filename} belum ada")
            continue
        samples = pick_samples(rows, latest_pen, seed=args.seed)
        counts = Counter(s["alasan_sampel"] for s in samples)
        ws.append([section, label, len(rows), len(samples),
                   counts.get("anomali/confidence rendah", 0),
                   counts.get("penonaktifan terbaru", 0),
                   counts.get("acak 2%", 0)])
        write_sheet(wb.create_sheet(), samples, section)

        pdf_pages = 0
        if not args.skip_pdf:
            pdf_path = os.path.join(args.out, f"halaman-{section}.pdf")
            pdf_pages = build_pdf(manifest, samples, pdf_path, label)
        summary.append({"section": section, "label": label,
                        "total": len(rows), "samples": len(samples),
                        "pdf_pages": pdf_pages, **counts})

    xlsx = os.path.join(args.out, "paket-review.xlsx")
    wb.save(xlsx)

    with open(os.path.join(args.out, "BACA-CARA-VALIDASI.txt"), "w",
              encoding="utf-8") as f:
        f.write(
            "PAKET VALIDASI MASTER DATA (BPKAD)\n"
            "=================================\n\n"
            "1. Buka paket-review.xlsx. Setiap sheet (C/G/H/J) berisi baris sampel.\n"
            "2. Kolom 'status' dan 'versi_regulasi' menunjukkan status master.\n"
            "3. Bandingkan dengan halaman sumber pada berkas halaman-<bagian>.pdf.\n"
            "   Nomor halaman yang tertera adalah nomor halaman asli Kepmendagri.\n"
            "4. Isi kolom: penilaian_bpkad (Setuju/Tidak setuju/Perlu koreksi),\n"
            "   kode_koreksi, uraian_koreksi, dan catatan_verifikator.\n"
            "5. Baris tanpa penilaian tetap berstatus provisional.\n"
        )

    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
