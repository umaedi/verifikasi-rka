#!/usr/bin/env python3
"""
Worker verifikasi: mengambil dokumen berstatus DRAFT dari PostgreSQL, menjalankan
pra-cek -> ekstraksi -> validasi (tools/verify_dppa.py), lalu menyimpan temuan.
Juga menjalankan pra-cek PRA-RKA dan mengirim outbox notifikasi ke SIAPTUBA
(worker/notifikasi.py).

Antrean memakai tabel documents (PRD §11, opsi tabel job): baris diklaim dengan
FOR UPDATE SKIP LOCKED sehingga beberapa worker aman berjalan bersamaan.
Kolom progress diperbarui per langkah dan ditampilkan sebagai stepper di web.

Pemakaian:
    .venv/bin/python worker/worker.py            # loop terus
    .venv/bin/python worker/worker.py --once     # proses antrean lalu keluar
"""
import argparse
import hashlib
import json
import os
import sys
import time
import traceback
from datetime import date, datetime, timezone

import pdfplumber
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))
import verify_dppa as v  # noqa: E402
import pra_rka_doc  # noqa: E402
from pra_rka_doc import bentuk_doc, kolom_temuan  # noqa: E402
import cocok_sipd  # noqa: E402
from envfile import load_env, require  # noqa: E402
import notifikasi  # noqa: E402

POLL_DETIK = 2
# jeda sambung ulang saat database tidak terjangkau (dobel tiap gagal)
JEDA_AWAL, JEDA_MAKS = 5, 60
# dokumen yang terkunci lebih lama dari ini dianggap ditinggal worker yang mati
BATAS_MACET = "15 minutes"


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def engine_version():
    h = hashlib.sha256()
    # rule pra-cek PRA-RKA (KLP, PAGU) ada di pra_rka_doc: ikut menentukan versi mesin
    for p in (os.path.abspath(v.__file__), v.KAMUS, os.path.abspath(pra_rka_doc.__file__)):
        with open(p, "rb") as f:
            h.update(f.read())
    return h.hexdigest()[:12]


class Job:
    def __init__(self, conn, doc):
        self.conn = conn
        self.doc = doc
        self.progress = doc["progress"]

    def step(self, kode, status, detail=None):
        st = next((s for s in self.progress if s["kode"] == kode), None)
        if st is None:
            raise RuntimeError(f"langkah '{kode}' tidak ada di progress dokumen {self.doc['id']}; "
                               "progress awal dibuat oleh web saat unggah.")
        st["status"] = status
        if status == "running":
            st["mulai"] = now_iso()
        else:
            st["selesai"] = now_iso()
        if detail is not None:
            st["detail"] = detail
        self.conn.execute("UPDATE documents SET progress=%s WHERE id=%s",
                          (Jsonb(self.progress), self.doc["id"]))

    def set(self, **cols):
        keys = list(cols)
        self.conn.execute(
            f"UPDATE documents SET {', '.join(f'{k}=%s' for k in keys)} WHERE id=%s",
            [Jsonb(cols[k]) if isinstance(cols[k], (dict, list)) else cols[k] for k in keys]
            + [self.doc["id"]])


def recover_stale(conn):
    rows = conn.execute(
        "UPDATE documents SET status='FAILED', locked_at=NULL, error_message="
        "'Proses terhenti: worker berhenti sebelum selesai. Unggah ulang atau jalankan ulang dari halaman dokumen.' "
        f"WHERE status IN ('EXTRACTING','EXTRACTED') AND locked_at < now() - interval '{BATAS_MACET}' "
        "RETURNING id").fetchall()
    for r in rows:
        print(f"[worker] dokumen {r['id']} macet > {BATAS_MACET}, ditandai FAILED", flush=True)


def claim(conn):
    with conn.transaction():
        return conn.execute(
            "UPDATE documents SET status='EXTRACTING', locked_at=now(), attempts=attempts+1 "
            "WHERE id = (SELECT id FROM documents WHERE status='DRAFT' ORDER BY created_at "
            "FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *").fetchone()


def pracek_pra_rka(conn, mst, kamus):
    """Pra-cek satu PRA-RKA yang antre; False bila antrean kosong."""
    with conn.transaction():
        row = conn.execute(
            "UPDATE pra_rka SET pracek_status='PROSES' WHERE id = (SELECT id FROM pra_rka WHERE pracek_status='ANTRE' "
            "ORDER BY updated_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING id").fetchone()
    if row is None:
        return False
    pid = row["id"]
    t0 = time.time()
    try:
        doc, klp = bentuk_doc(conn, pid, kamus)
        temuan, cakupan = v.validate(doc, mst, kamus, date.today())
        temuan = klp + list(temuan)
        urut = {"E": 0, "W": 1, "I": 2}
        temuan.sort(key=lambda t: (urut[t["severity"]], t["rule_id"]))
        for t in temuan:
            t["kolom"] = kolom_temuan(t)
        hasil = {"versi_mesin": engine_version(), "skor": v.skor(temuan), "cakupan": cakupan,
                 "jumlah": {s: sum(1 for t in temuan if t["severity"] == s) for s in "EWI"},
                 "temuan": [{k: ("" if t.get(k) is None else str(t[k])) for k in
                             ("rule_id", "severity", "pesan", "baris", "kolom", "kode", "diharapkan", "aktual", "rujukan")}
                            for t in temuan]}
        status = "SELESAI"
    except psycopg.OperationalError:
        raise
    except Exception as e:  # dicatat ke PRA-RKA; worker lanjut
        traceback.print_exc()
        hasil, status = {"error": f"{type(e).__name__}: {e}"}, "GAGAL"
    # hanya bila isian tidak diubah selama diproses (simpan mengembalikan status ke BELUM)
    conn.execute("UPDATE pra_rka SET pracek_status=%s, pracek=%s, pracek_at=now() WHERE id=%s AND pracek_status='PROSES'",
                 (status, Jsonb(hasil), pid))
    print(f"[worker] pra-cek PRA-RKA {pid}: {status} dalam {time.time() - t0:.1f} dtk", flush=True)
    return True


def cocokkan_sipd(conn, upload_dir):
    """Cocokkan satu cetakan SIPD yang antre dengan PRA-RKA disetujui; False bila kosong."""
    with conn.transaction():
        row = conn.execute(
            "UPDATE pencocokan_sipd SET status='PROSES' WHERE id = (SELECT id FROM pencocokan_sipd WHERE status='ANTRE' "
            "ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *").fetchone()
    if row is None:
        return False
    t0 = time.time()
    pra = conn.execute("SELECT p.id, p.tahun, p.skpd_id, p.sub_kegiatan_kode, s.kode_dummy FROM pra_rka p "
                       "JOIN skpd s ON s.id=p.skpd_id WHERE p.id=%s", (row["pra_rka_id"],)).fetchone()
    hasil, galat = None, None
    try:
        sipd = v.extract(os.path.join(upload_dir, row["file_path"]), "RKA", pra["tahun"])
        if not sipd["text_layer"]:
            raise v.EkstraksiError("Berkas tidak memiliki lapisan teks (hasil pindai). Unggah PDF hasil cetak langsung dari SIPD.")
        if sipd["masalah"]:
            raise v.EkstraksiError("Cetakan SIPD tidak terbaca utuh: " + "; ".join(sipd["masalah"]))
        doc, _ = bentuk_doc(conn, pra["id"])
        hasil = cocok_sipd.bandingkan(doc, sipd, skpd_kode_dummy=pra["kode_dummy"])
        hasil["ekstraksi"] = {"halaman": sipd["halaman"], "murni": bool(sipd.get("murni")),
                              "rekening": len(sipd["rekening"]), "item": len(sipd["item"])}
        status = "SESUAI" if hasil["ringkasan"]["E"] == 0 else "TIDAK_SESUAI"
    except psycopg.OperationalError:
        raise
    except Exception as e:  # dicatat ke baris pencocokan; worker lanjut
        if not isinstance(e, v.EkstraksiError):
            traceback.print_exc()
        status, galat = "GAGAL", str(e) if isinstance(e, v.EkstraksiError) else f"{type(e).__name__}: {e}"
    with conn.transaction():
        conn.execute("UPDATE pencocokan_sipd SET status=%s, hasil=%s, galat=%s, selesai_at=now() WHERE id=%s",
                     (status, Jsonb(hasil) if hasil else None, galat, row["id"]))
        if status in ("SESUAI", "TIDAK_SESUAI"):
            e_ = hasil["ringkasan"]["E"]
            judul = "Input SIPD sesuai PRA-RKA" if status == "SESUAI" else "Input SIPD berbeda dengan PRA-RKA"
            isi = (f"Cetakan SIPD {pra['sub_kegiatan_kode']} sesuai dengan PRA-RKA yang disetujui." if status == "SESUAI"
                   else f"Cetakan SIPD {pra['sub_kegiatan_kode']} memiliki {e_} selisih dengan PRA-RKA yang disetujui.")
            data = {"pra_rka_id": str(pra["id"]), "pencocokan_id": str(row["id"]), "status": status}
            notifikasi.antrekan(conn, "pra_rka.pencocokan", pra["id"], judul, isi, "operator_skpd", pra["skpd_id"], data)
            if status == "TIDAK_SESUAI":
                notifikasi.antrekan(conn, "pra_rka.pencocokan", pra["id"], judul, isi, "verifikator_bpkad", None, data)
    print(f"[worker] pencocokan SIPD {row['id']}: {status} dalam {time.time() - t0:.1f} dtk", flush=True)
    return True


def process(conn, doc, upload_dir, mst, kamus):
    job = Job(conn, doc)
    path = os.path.join(upload_dir, doc["file_path"])

    # 1. pra-cek
    job.step("pracek", "running")
    if not os.path.exists(path):
        raise FileNotFoundError(f"berkas {path} tidak ditemukan; periksa UPLOAD_DIR web dan worker "
                                "menunjuk folder yang sama")
    with pdfplumber.open(path) as pdf:
        n_hal = len(pdf.pages)
        n_char = sum(len(p.chars) for p in pdf.pages)
    if n_char < 100:
        job.step("pracek", "failed", f"{n_hal} halaman, tanpa lapisan teks (hasil scan)")
        job.set(status="EXTRACTED_NEEDS_REVIEW", halaman=n_hal, locked_at=None,
                processed_at=datetime.now(timezone.utc),
                error_message="Dokumen scan, akurasi ekstraksi tidak dijamin. MVP hanya menerima "
                              "PDF digital hasil SIPD (PRD D1).")
        return
    job.step("pracek", "done", f"{n_hal} halaman, lapisan teks tersedia")

    # 2. ekstraksi
    job.step("ekstraksi", "running")
    ex = v.extract(path, doc["jenis"], doc["tahun_anggaran"])
    h = ex["header"]
    sk = h.get("Sub Kegiatan", {})
    ringkas = (f"profil {ex['profil']}: {len(h)} isian header, {len(ex['indikator'])} indikator, "
               f"{len(ex['rekening'])} rekening, {len(ex['item'])} item belanja"
               + (f", {len(ex['realisasi'])} bulan realisasi" if ex["realisasi"] else ""))
    # pemeriksaan konsistensi hasil ekstraksi; fallback AI (nawasena) menyusul
    konsisten = "konsisten" if not ex["masalah"] else "PERLU DICEK: " + "; ".join(ex["masalah"][:3])
    job.step("ekstraksi", "done", f"{ringkas}. Hasil {konsisten}")
    job.set(status="EXTRACTED", halaman=n_hal, tanggal_dokumen=ex["tanggal"],
            skpd=h.get("Organisasi", {}).get("uraian"),
            sub_kegiatan_kode=sk.get("kode"), sub_kegiatan_uraian=sk.get("uraian"),
            total_anggaran=ex["total"].get("sub_kegiatan_setelah",
                                           h.get("Alokasi Tahun", {}).get("rupiah")),
            ekstraksi=json.loads(json.dumps(ex, default=str)))

    # 3. pencocokan master + rule
    job.step("validasi", "running")
    temuan, cakupan = v.validate(ex, mst, kamus, doc["tanggal_acuan"])
    urut = {"E": 0, "W": 1, "I": 2}
    temuan.sort(key=lambda t: (urut[t["severity"]], t["rule_id"]))
    n_eval = sum(1 for x in cakupan.values() if x == "dievaluasi")
    job.step("validasi", "done", f"{n_eval} dari {len(cakupan)} rule dievaluasi, {len(temuan)} temuan")

    # 4. simpan hasil
    job.step("selesai", "running")
    jumlah = {s: sum(1 for t in temuan if t["severity"] == s) for s in "EWI"}
    with conn.transaction():
        conn.execute("DELETE FROM findings WHERE document_id=%s", (doc["id"],))
        with conn.cursor() as cur:
            cur.executemany(
                "INSERT INTO findings (document_id, urutan, rule_id, severity, pesan, halaman, baris, kode, "
                "diharapkan, aktual, rujukan, master_provisional) "
                "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                [(doc["id"], i, t["rule_id"], t["severity"], t["pesan"],
                  t["halaman"] if isinstance(t["halaman"], int) else None,
                  str(t["baris"]) if t["baris"] not in (None, "") else None,
                  t["kode"] or None, str(t["diharapkan"]) if t["diharapkan"] else None,
                  str(t["aktual"]) if t["aktual"] else None, t["rujukan"] or None,
                  t["master_provisional"]) for i, t in enumerate(temuan)])
        job.set(status="VALIDATED", skor=v.skor(temuan), jumlah_e=jumlah["E"], jumlah_w=jumlah["W"],
                jumlah_i=jumlah["I"], cakupan_rule=cakupan, engine_version=engine_version(),
                locked_at=None, processed_at=datetime.now(timezone.utc), error_message=None)
        job.step("selesai", "done", f"skor {v.skor(temuan)} (E={jumlah['E']}, W={jumlah['W']}, I={jumlah['I']})")


def run(once):
    load_env()
    dsn = require("DATABASE_URL", "Contoh: lihat .env.example.")
    upload_dir = require("UPLOAD_DIR", "Isi dengan folder unggahan yang sama dengan web, mis. /srv/verifikasi-rka/uploads.")
    if not os.path.isdir(upload_dir):
        raise SystemExit(f"UPLOAD_DIR={upload_dir} bukan folder yang ada. Buat foldernya atau perbaiki .env.")
    with open(v.KAMUS, encoding="utf-8") as f:
        kamus = json.load(f)

    notif = (os.environ.get("SIAPTUBA_NOTIF_URL", "").strip(), os.environ.get("SIAPTUBA_NOTIF_SECRET", "").strip())
    if not all(notif):
        notif = None
        print("[worker] SIAPTUBA_NOTIF_URL/SECRET kosong: notifikasi tetap di outbox, tidak dikirim", flush=True)

    print(f"[worker] siap; engine {engine_version()}, upload {upload_dir}", flush=True)
    jeda = JEDA_AWAL
    while True:
        conn = None
        try:
            conn = psycopg.connect(dsn, row_factory=dict_row, autocommit=True)
            mst = v.Master(dsn)
        except psycopg.OperationalError as e:
            if conn is not None:
                conn.close()
            print(f"[worker] gagal terhubung ke database ({e}); coba lagi dalam {jeda} dtk", flush=True)
            time.sleep(jeda)
            jeda = min(jeda * 2, JEDA_MAKS)
            continue
        jeda = JEDA_AWAL
        # pra-cek yang terhenti saat worker sebelumnya mati: masukkan lagi ke antrean (idempoten)
        conn.execute("UPDATE pra_rka SET pracek_status='ANTRE' WHERE pracek_status='PROSES'")
        conn.execute("UPDATE pencocokan_sipd SET status='ANTRE' WHERE status='PROSES'")
        try:
            if loop(conn, mst, upload_dir, kamus, once, notif):
                return
        except psycopg.OperationalError as e:
            # koneksi putus (mis. VPN): sambung ulang; dokumen yang sedang diproses
            # ditandai FAILED oleh recover_stale setelah BATAS_MACET
            print(f"[worker] koneksi database terputus ({e}); menyambung ulang dalam {jeda} dtk", flush=True)
            time.sleep(jeda)
        finally:
            for c in (conn, mst):
                try:
                    c.close()
                except Exception:  # koneksi yang sudah putus tidak perlu ditutup rapi
                    pass


def loop(conn, mst, upload_dir, kamus, once, notif=None):
    """Proses antrean sampai koneksi putus; True bila --once dan antrean habis."""
    while True:
        recover_stale(conn)
        if pracek_pra_rka(conn, mst, kamus):
            continue
        if cocokkan_sipd(conn, upload_dir):
            continue
        if notif and notifikasi.kirim_satu(conn, *notif):
            continue
        doc = claim(conn)
        if doc is None:
            if once:
                return True
            time.sleep(POLL_DETIK)
            continue
        print(f"[worker] memproses {doc['id']} ({doc['file_name']})", flush=True)
        t0 = time.time()
        try:
            process(conn, doc, upload_dir, mst, kamus)
            print(f"[worker] selesai {doc['id']} dalam {time.time() - t0:.1f} dtk", flush=True)
        except psycopg.OperationalError:
            raise  # status dokumen tidak bisa ditulis; ditangani run() dengan sambung ulang
        except Exception as e:  # dicatat ke dokumen; worker lanjut ke antrean berikutnya
            # EkstraksiError berisi pesan untuk pengguna; error lain dicatat lengkap di log
            pesan = str(e) if isinstance(e, v.EkstraksiError) else f"{type(e).__name__}: {e}"
            if not isinstance(e, v.EkstraksiError):
                traceback.print_exc()
            job = Job(conn, doc)
            running = next((s["kode"] for s in job.progress if s["status"] == "running"), None)
            if running:
                job.step(running, "failed", pesan)
            job.set(status="FAILED", locked_at=None, error_message=pesan,
                    processed_at=datetime.now(timezone.utc))

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--once", action="store_true", help="proses antrean yang ada lalu keluar")
    run(ap.parse_args().once)
