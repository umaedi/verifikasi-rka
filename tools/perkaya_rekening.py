#!/usr/bin/env python3
"""
Isi tabel rekening_cari untuk pencarian kode rekening belanja berdasarkan makna (PRD D53).

Untuk setiap kode rekening belanja aktif (akun 5, sub rincian objek) di master_rekening:
  1. LLM (OpenRouter) menulis "pengetahuan AI": contoh barang/jasa, sinonim, istilah sehari-hari,
     dan nama produk yang lazim dibelanjakan dengan kode itu, berdasarkan uraian, jalur induk, dan
     keterangan Kepmendagri;
  2. uraian + jalur induk + pengetahuan AI dijadikan embedding (768 dimensi) dan disimpan di pgvector.

Master Kepmendagri TIDAK diubah: pengetahuan AI hanya dipakai mesin pencari dan tidak ditampilkan
sebagai keterangan resmi. Kode yang teks sumbernya tidak berubah dilewati (kecuali --ulang); baris
untuk kode yang tidak lagi aktif dihapus.

  .venv/bin/python tools/perkaya_rekening.py [--ulang] [--batas N] [--kode 5.1.02.02.015.00005 ...]

Butuh DATABASE_URL dan OPENROUTER_API_KEY (.env). Opsional: PERKAYA_MODEL, EMBED_MODEL.
"""
import argparse
import concurrent.futures as cf
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

import psycopg

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from envfile import load_env, require  # noqa: E402

DIMENSI = 768
UKURAN_BATCH = 20
PARALEL = 6

PROMPT = """Anda membantu mesin pencari kode rekening belanja APBD (Kepmendagri 050-5889/2021 beserta perubahannya)
untuk pemerintah kabupaten. Untuk setiap kode di bawah, tulis "pengetahuan" yang membantu pengguna menemukan
kode itu dengan kata sehari-hari.

Isi pengetahuan (Bahasa Indonesia, maksimal 60 kata, berupa daftar dipisah koma):
- contoh konkret barang/jasa yang lazim dibelanjakan pemerintah daerah dengan kode ini;
- sinonim dan istilah sehari-hari, termasuk istilah asing yang umum (mis. software, cloud, catering);
- nama produk/merek/layanan populer bila relevan (mis. Zoom, Microsoft 365, ChatGPT, antivirus untuk software)
  karena pengguna sering mengetik nama produk;
- sifat transaksinya bila membedakan dari kode lain yang mirip: langganan/sewa per periode, pemeliharaan/perawatan,
  pembelian aset yang manfaatnya lebih dari setahun (modal), atau barang habis pakai.

Aturan:
- Uraian dan keterangan Kepmendagri adalah sumber kebenaran. Jangan menafsirkan ulang, memperluas, atau
  mempersempit maknanya; jangan memasukkan barang/jasa yang jelas termasuk kode lain.
- Bila uraian sudah sangat spesifik, cukup sinonim dan beberapa contoh.
- Jangan menyebut kode rekening, nominal, atau kalimat pembuka.
- Jawab HANYA JSON: {"hasil": [{"kode": "...", "pengetahuan": "..."}]} untuk SEMUA kode yang diberikan.

Kode rekening:
"""


def openrouter(path, body, kunci, percobaan=4):
    for i in range(percobaan):
        try:
            req = urllib.request.Request(f"https://openrouter.ai/api/v1/{path}", data=json.dumps(body).encode(),
                                         headers={"Authorization": f"Bearer {kunci}", "Content-Type": "application/json",
                                                  "HTTP-Referer": "https://maduaro.tulangbawangkab.go.id", "X-Title": "MADUARO TUBA"})
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.loads(r.read())
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
            if i == percobaan - 1:
                raise
            print(f"  ulang {path} ({e})", file=sys.stderr)
            time.sleep(3 * (i + 1))


def perkaya(batch, kunci, model):
    daftar = [{"kode": k, "uraian": u, "induk": jalur, "keterangan": ket} for k, u, jalur, ket in batch]
    d = openrouter("chat/completions", {
        "model": model, "temperature": 0.3, "max_tokens": 6000, "reasoning": {"enabled": False},
        "response_format": {"type": "json_object"}, "provider": {"data_collection": "deny"},
        "messages": [{"role": "user", "content": PROMPT + json.dumps(daftar, ensure_ascii=False, indent=0)}],
    }, kunci)
    isi = (d.get("choices") or [{}])[0].get("message", {}).get("content") or ""
    try:
        hasil = json.loads(re.sub(r"^```(?:json)?\s*|\s*```$", "", isi.strip()))["hasil"]
    except (json.JSONDecodeError, KeyError, TypeError):
        return {}
    kode = {b[0] for b in batch}
    return {h["kode"]: str(h.get("pengetahuan") or "").strip()[:600] for h in hasil
            if isinstance(h, dict) and h.get("kode") in kode}


def embed(teks, kunci, model):
    d = openrouter("embeddings", {"model": model, "input": teks, "dimensions": DIMENSI}, kunci)
    return [x["embedding"] for x in sorted(d["data"], key=lambda x: x["index"])]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ulang", action="store_true", help="proses ulang semua kode walau teks sumber tidak berubah")
    ap.add_argument("--batas", type=int, default=0, help="proses paling banyak N kode (uji)")
    ap.add_argument("--kode", nargs="*", help="hanya kode tertentu")
    args = ap.parse_args()
    load_env()
    kunci = require("OPENROUTER_API_KEY", "")
    model = os.environ.get("PERKAYA_MODEL") or os.environ.get("SARAN_AI_MODEL") or "deepseek/deepseek-v4.1-flash"
    model_emb = os.environ.get("EMBED_MODEL") or "google/gemini-embedding-001"
    db = psycopg.connect(require("DATABASE_URL", "").split("?")[0], autocommit=True)

    nama = dict(db.execute("SELECT kode, uraian FROM master_rekening WHERE kode LIKE '5.%%' AND level <> 'sub_rincian_objek'").fetchall())
    rows = db.execute("SELECT kode, uraian, keterangan FROM master_rekening WHERE status='aktif' AND level='sub_rincian_objek' "
                      "AND kode LIKE '5.%%' ORDER BY kode").fetchall()
    aktif = {r[0] for r in rows}
    n_hapus = db.execute("DELETE FROM rekening_cari WHERE NOT (kode = ANY(%s))", (list(aktif),)).rowcount
    lama = dict(db.execute("SELECT kode, teks_sumber || '|' || model_llm || '|' || model_embedding FROM rekening_cari").fetchall())

    kerja = []
    for kode, uraian, ket in rows:
        s = kode.split(".")
        jalur = " > ".join(x for x in (nama.get(".".join(s[:i]), "") for i in (2, 3, 4, 5)) if x)
        sumber = f"{uraian} | {jalur} | {ket or ''}"
        if args.kode and kode not in args.kode:
            continue
        if not args.ulang and lama.get(kode) == f"{sumber}|{model}|{model_emb}":
            continue
        kerja.append((kode, uraian, jalur, ket or "", sumber))
    if args.batas:
        kerja = kerja[:args.batas]
    print(f"{len(rows)} kode aktif; {len(kerja)} diproses; {n_hapus} baris kode nonaktif dihapus. LLM {model}, embedding {model_emb}.")
    if not kerja:
        return

    SQL = """INSERT INTO rekening_cari (kode, teks_sumber, pengetahuan_ai, model_llm, model_embedding, embedding, diperbarui_at)
             VALUES (%s, %s, %s, %s, %s, %s::vector, now())
             ON CONFLICT (kode) DO UPDATE SET teks_sumber=EXCLUDED.teks_sumber, pengetahuan_ai=EXCLUDED.pengetahuan_ai,
               model_llm=EXCLUDED.model_llm, model_embedding=EXCLUDED.model_embedding, embedding=EXCLUDED.embedding,
               diperbarui_at=now()"""

    def proses(bt):
        """Satu batch: pengayaan LLM lalu embedding. Batch LLM gagal tetap diembed tanpa pengetahuan."""
        try:
            pengetahuan = perkaya([b[:4] for b in bt], kunci, model)
        except Exception as e:
            print(f"  pengayaan gagal: {e}", file=sys.stderr)
            pengetahuan = {}
        vek = embed([f"{u}. {j}. {pengetahuan.get(k, '')}".strip() for k, u, j, _, _ in bt], kunci, model_emb)
        # kode tanpa pengetahuan disimpan dengan model_llm kosong agar diproses ulang pada jalankan berikutnya
        return [(k, sumber, pengetahuan.get(k, ""), model if pengetahuan.get(k) else "", model_emb,
                 "[" + ",".join(f"{x:.6f}" for x in v) + "]") for (k, _, _, _, sumber), v in zip(bt, vek)]

    mulai, simpan, tanpa = time.time(), 0, 0
    batches = [kerja[i:i + UKURAN_BATCH] for i in range(0, len(kerja), UKURAN_BATCH)]
    with cf.ThreadPoolExecutor(PARALEL) as ex:
        for i, f in enumerate(cf.as_completed([ex.submit(proses, bt) for bt in batches]), 1):
            try:
                baris = f.result()
            except Exception as e:  # embedding gagal: batch dilewati, diproses pada jalankan berikutnya
                print(f"  batch gagal: {e}", file=sys.stderr)
                continue
            with db.cursor() as cur:  # satu perjalanan jaringan per batch
                cur.executemany(SQL, baris)
            simpan += len(baris)
            tanpa += sum(1 for b in baris if not b[2])
            if i % 20 == 0 or i == len(batches):
                print(f"  {i}/{len(batches)} batch, {simpan} kode tersimpan ({time.time() - mulai:.0f} dtk)", flush=True)
    print(f"Selesai: {simpan} kode disimpan ({tanpa} tanpa pengetahuan AI; jalankan ulang untuk melengkapinya), {time.time() - mulai:.0f} dtk.")


if __name__ == "__main__":
    main()
