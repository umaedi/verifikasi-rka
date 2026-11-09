"""
Bentuk isian PRA-RKA (tabel pra_rka & pra_rka_rincian) menjadi dict berstruktur
sama dengan hasil ekstraksi_sipd.extract(), agar rule verify_dppa.validate()
dipakai apa adanya untuk pra-cek. Ditambah rule kelengkapan isian (KLP).
"""
import re
from decimal import Decimal

ANGKA_RE = re.compile(r"^[\d.,\s]+$")  # satuan yang isinya hanya angka (harga terketik di kolom satuan)
KODE_RE = re.compile(r"^\d+(\.\d+)+$")

# kolom form PRA-RKA (web/src/components/pra-rka/PraRkaForm.tsx, atribut data-kolom) untuk tiap isian
KOLOM = {"kelompok_sasaran": "kelompokSasaran", "lokasi": "lokasi", "keterangan": "keterangan",
         "capaian_tolok_ukur": "capaianTolokUkur", "capaian_target": "capaianTarget",
         "hasil_tolok_ukur": "hasilTolokUkur", "hasil_target": "hasilTarget"}
# label lokasi temuan rule VR (verify_dppa) -> kolom form
KOLOM_LABEL = {"sumber pendanaan": "sumberDana", "lokasi": "lokasi", "penandatangan": "penandatangan",
               "keluaran": "keluaranTarget", "keluaran sub kegiatan": "keluaranTarget",
               "capaian": "capaianTarget", "capaian program": "capaianTarget",
               "hasil": "hasilTarget", "masukan": "rincian", "alokasi tahun": "rincian",
               "jumlah anggaran sub kegiatan": "rincian", "waktu pelaksanaan": "waktu",
               "kelompok sasaran": "kelompokSasaran"}


def kolom_temuan(t):
    """Kolom form yang dituju satu temuan pra-cek ("" bila tidak dapat dipetakan): ref dari rule
    item/KLP, kode rekening, label isian, selain itu bagian identitas sub kegiatan."""
    if t.get("ref"):
        return t["ref"]
    baris = str(t.get("baris") or "").strip()
    if KODE_RE.match(baris) and baris.startswith("5"):
        return f"rekening:{baris}"
    return KOLOM_LABEL.get(baris.lower(), "header" if baris else "")


def _rp(v):
    return "Rp" + f"{int(v):,}".replace(",", ".") + ",00"


def _angka(v):
    if v is None:
        return ""
    v = Decimal(v)
    return f"{v:,.2f}".rstrip("0").rstrip(".").replace(",", "_").replace(".", ",").replace("_", ".")


def bentuk_doc(conn, pra_id, kamus=None):
    """conn: psycopg (dict_row). Mengembalikan (doc, temuan_kelengkapan).
    kamus (data/rules/kamus.json) mengaktifkan cek salah ketik isian & batas kapitalisasi."""
    p = conn.execute("SELECT p.*, s.kode AS skpd_kode, s.nama AS skpd_nama FROM pra_rka p "
                     "JOIN skpd s ON s.id = p.skpd_id WHERE p.id = %s", (pra_id,)).fetchone()
    if p is None:
        raise ValueError(f"PRA-RKA {pra_id} tidak ditemukan")
    rinci = conn.execute("SELECT * FROM pra_rka_rincian WHERE pra_rka_id = %s ORDER BY urutan", (pra_id,)).fetchall()

    h = {x["label"]: {"nilai": f"{x['kode']} - {x['uraian']}", "kode": x["kode"], "uraian": x["uraian"], "halaman": None}
         for x in p["hierarki"]}
    h["Organisasi"] = {"nilai": f"{p['skpd_kode']} - {p['skpd_nama']}", "kode": p["skpd_kode"],
                       "uraian": p["skpd_nama"], "halaman": None}
    total = sum(int(r["jumlah"]) for r in rinci)
    h["Alokasi Tahun"] = {"nilai": _rp(total), "rupiah": total, "halaman": None}
    h["Keluaran Sub Kegiatan"] = {"nilai": p["keluaran_tolok_ukur"], "halaman": None}
    if p["sumber_dana_kode"]:
        sd = conn.execute("SELECT uraian FROM master_sumber_pendanaan WHERE kode = %s", (p["sumber_dana_kode"],)).fetchone()
        h["Sumber Pendanaan"] = {"nilai": sd["uraian"] if sd else p["sumber_dana_kode"], "halaman": None}

    target_keluaran = f"{_angka(p['keluaran_target'])} {p['keluaran_satuan']}".strip() if p["keluaran_target"] is not None else ""
    indikator = [
        {"level": "capaian", "label": "Capaian Program", "tu_setelah": p["capaian_tolok_ukur"] or "", "target_setelah": p["capaian_target"] or ""},
        {"level": "masukan", "label": "Masukan", "tu_setelah": "Dana yang Dibutuhkan", "target_setelah": _rp(total)},
        {"level": "keluaran", "label": "Keluaran", "tu_setelah": p["keluaran_tolok_ukur"], "target_setelah": target_keluaran},
        {"level": "hasil", "label": "Hasil", "tu_setelah": p["hasil_tolok_ukur"] or "", "target_setelah": p["hasil_target"] or ""},
    ]
    for r in indikator:
        r.update({"tu_sebelum": "", "target_sebelum": "", "halaman": None})

    # rekening berjenjang 5 > 5.1 > 5.1.02 > ... > sub rincian objek, nilai = jumlah item di bawahnya
    nilai = {}
    for r in rinci:
        seg = r["rekening_kode"].split(".")
        for i in range(1, len(seg) + 1):
            k = ".".join(seg[:i])
            nilai[k] = nilai.get(k, 0) + int(r["jumlah"])
    nama = {x["kode"]: x["uraian"] for x in conn.execute(
        "SELECT kode, uraian FROM master_rekening WHERE kode = ANY(%s)", (list(nilai),)).fetchall()}
    rekening = [{"kode": k, "uraian": nama.get(k, ""), "halaman": None, "sebelum": None, "setelah": v, "selisih": None}
                for k, v in sorted(nilai.items(), key=lambda kv: [int(x) for x in kv[0].split(".")])]

    item = []
    for r in rinci:
        koef = " x ".join(f"{_angka(f['volume'])} {f['satuan']}" for f in r["koefisien"])
        item.append({"uraian": r["uraian"], "halaman": None, "baris": r["urutan"], "rekening": r["rekening_kode"],
                     "ref": f"rincian:{r['id']}",
                     "spesifikasi": r["spesifikasi"], "sebelum": None, "selisih": None,
                     "setelah": {"koefisien": koef, "volume": float(r["volume"]), "satuan": r["satuan"],
                                 "harga": int(r["harga"]), "ppn_persen": float(r["ppn_persen"]), "jumlah": int(r["jumlah"])}})

    doc = {"file": f"PRA-RKA {p['tahun']}", "jenis": "PRA-RKA", "header": h, "indikator": indikator,
           "rekening": rekening, "item": item, "sumber_dana_rincian": [],
           "total": {"sub_kegiatan_setelah": total}, "realisasi": {}, "tanggal": None, "halaman": 0,
           "text_layer": True}

    klp = []
    def tambah(sev, pesan, baris, ref, rule="KLP"):
        klp.append({"rule_id": rule, "severity": sev, "pesan": pesan, "halaman": "", "baris": baris, "ref": ref, "kode": "",
                    "diharapkan": "", "aktual": "", "rujukan": "Kelengkapan isian PRA-RKA", "master_provisional": False,
                    "status": "OPEN"})
    if not rinci:
        tambah("E", "Rincian belanja masih kosong.", "Rincian anggaran belanja", "tambahRekening")
    if not p["sumber_dana_kode"]:
        tambah("E", "Sumber pendanaan belum dipilih.", "Sumber Pendanaan", "sumberDana")
    if p["keluaran_target"] is None or p["keluaran_target"] <= 0:
        tambah("E", "Target indikator keluaran belum diisi.", "Keluaran", "keluaranTarget")
    for r in rinci:
        if int(r["harga"]) <= 0:
            tambah("E", "Harga item Rp0.", r["uraian"], f"rincian:{r['id']}:harga")
    if not p["penandatangan_nip"]:
        tambah("W", "Penandatangan belum dipilih.", "Penandatangan", "penandatangan")
    if not (p["lokasi"] or "").strip():
        tambah("W", "Lokasi belum diisi.", "Lokasi", "lokasi")

    # satuan berisi angka: biasanya harga terketik di kolom satuan
    for r in rinci:
        for f in r["koefisien"]:
            if ANGKA_RE.match(str(f.get("satuan") or "")):
                tambah("E", f"Satuan koefisien \"{f['satuan']}\" berupa angka; isi dengan satuan seperti Unit, "
                            "Orang, Bulan, atau Paket (kemungkinan harga terketik di kolom satuan).", r["uraian"],
                       f"rincian:{r['id']}:satuan")
                break

    # target capaian/hasil tanpa satuan, mis. "90" -> "90 Persen"
    for kol, label in (("capaian_target", "Capaian Program"), ("hasil_target", "Hasil")):
        t = (p[kol] or "").strip()
        if t and re.fullmatch(r"[\d.,]+", t):
            tambah("W", f"Target {label} \"{t}\" tanpa satuan (mis. \"{t} Persen\").", label, KOLOM[kol])

    # PAGU (D45): total PRA-RKA sebidang/SKPD (semua status, termasuk ini) <= pagu bidang/SKPD
    def jumlah(sql, arg):
        return int(conn.execute(sql, arg).fetchone()["n"] or 0)
    ps = conn.execute("SELECT nilai FROM pagu_skpd WHERE tahun=%s AND skpd_id=%s", (p["tahun"], p["skpd_id"])).fetchone()
    lain_skpd = jumlah("SELECT sum(total_anggaran) AS n FROM pra_rka WHERE tahun=%s AND skpd_id=%s AND id<>%s",
                       (p["tahun"], p["skpd_id"], pra_id))
    if ps is None:
        tambah("E", "Pagu SKPD belum ditetapkan BAPPERIDA.", "Pagu", "rincian", "PAGU")
    elif lain_skpd + total > int(ps["nilai"]):
        tambah("E", f"Total PRA-RKA SKPD {_rp(lain_skpd + total)} melebihi pagu SKPD {_rp(ps['nilai'])} "
                    f"(lebih {_rp(lain_skpd + total - int(ps['nilai']))}).", "Pagu", "rincian", "PAGU")
    if p["bidang_id"] is not None:
        pb = conn.execute("SELECT b.nama, pb.nilai FROM bidang b LEFT JOIN pagu_bidang pb ON pb.bidang_id=b.id AND pb.tahun=%s "
                          "WHERE b.id=%s", (p["tahun"], p["bidang_id"])).fetchone()
        lain = jumlah("SELECT sum(total_anggaran) AS n FROM pra_rka WHERE tahun=%s AND bidang_id=%s AND id<>%s",
                      (p["tahun"], p["bidang_id"], pra_id))
        if pb["nilai"] is None:
            tambah("E", f"Pagu {pb['nama']} belum dibagi Kepala SKPD.", "Pagu", "rincian", "PAGU")
        elif lain + total > int(pb["nilai"]):
            tambah("E", f"Total PRA-RKA {pb['nama']} {_rp(lain + total)} melebihi pagu bidang {_rp(pb['nilai'])} "
                        f"(lebih {_rp(lain + total - int(pb['nilai']))}); kurangi rincian atau minta Kepala SKPD menambah "
                        "pagu bidang.", "Pagu", "rincian", "PAGU")

    if kamus:
        # salah ketik pada isian teks yang diketik SKPD (indikator keluaran dari master tidak diperiksa)
        isian = (("kelompok_sasaran", "Kelompok Sasaran"), ("lokasi", "Lokasi"), ("keterangan", "Keterangan"),
                 ("capaian_tolok_ukur", "Capaian Program"), ("capaian_target", "Capaian Program"),
                 ("hasil_tolok_ukur", "Hasil"), ("hasil_target", "Hasil"))
        for kol, label in isian:
            teks = (p[kol] or "").lower()
            for salah, benar in kamus.get("salah_ketik", {}).items():
                if re.search(r"\b%s\b" % re.escape(salah), teks):
                    tambah("W", f"Kemungkinan salah ketik pada {label}: \"{salah}\" → \"{benar}\".", label, KOLOM[kol])

        # aset di rekening "tidak memenuhi kriteria kapitalisasi" dengan harga satuan di atas batas
        bk = kamus.get("batas_kapitalisasi") or {}
        for r in rinci:
            if bk and any(r["rekening_kode"].startswith(k + ".") for k in bk.get("rekening", [])) \
                    and int(r["harga"]) >= bk["nilai"]:
                tambah("W", f"Harga satuan {_rp(r['harga'])} di rekening aset yang tidak memenuhi kriteria kapitalisasi "
                            f"(batas {_rp(bk['nilai'])}); pertimbangkan Belanja Modal (5.2).", r["uraian"],
                       f"rincian:{r['id']}:uraian")
    return doc, klp
