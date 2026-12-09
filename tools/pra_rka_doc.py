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


def cek_penandaan(conn, p, rinci):
    """Rule PND: sumber dana pajak daerah yang ditandai (Opsen PKB, PAT, PBJT-TL, Pajak Rokok, Bagi Hasil
    Pajak Rokok) hanya boleh mendanai sub kegiatan di daftar penandaannya (master_penandaan). Untuk penandaan
    yang juga memuat rekening belanja (iuran JKN), rincian di rekening tersebut juga sah. Arahnya satu:
    sub kegiatan di daftar tetap boleh didanai sumber lain."""
    def penandaan_dari(kode):
        if not kode:
            return None
        return conn.execute("SELECT penandaan FROM master_penandaan WHERE jenis = 'sumber_dana' AND "
                            "(kode = %s OR %s LIKE kode || '.%%') ORDER BY length(kode) DESC LIMIT 1",
                            (kode, kode)).fetchone()

    def daftar(nama, jenis):
        return {r["kode"] for r in conn.execute("SELECT kode FROM master_penandaan WHERE penandaan = %s AND jenis = %s",
                                                (nama, jenis)).fetchall()}

    out, cache = [], {}

    def info(nama):
        if nama not in cache:
            sub, rek = daftar(nama, "sub_kegiatan"), daftar(nama, "rekening")
            kab = sum(1 for k in sub if k.split(".")[3] == "2")
            cache[nama] = (sub, rek, kab)
        return cache[nama]

    def temuan(pesan, baris, ref, nama):
        out.append({"rule_id": "PND", "severity": "E", "pesan": pesan, "halaman": "", "baris": baris, "ref": ref,
                    "kode": p["sub_kegiatan_kode"], "diharapkan": "", "aktual": "",
                    "rujukan": f"Pedoman Penyusunan APBD TA 2027: Penandaan Penggunaan Hasil Penerimaan Pajak Daerah ({nama})",
                    "master_provisional": False, "status": "OPEN"})

    def alasan(nama):
        sub, rek, kab = info(nama)
        if not kab:
            s = f"{nama} ditandai hanya untuk sub kegiatan kewenangan provinsi/otsus; kabupaten memakai sumber dana bagi hasilnya."
        else:
            s = f"{nama} ditandai hanya untuk {kab} sub kegiatan kabupaten/kota tertentu"
            s += " atau rincian di rekening iuran JKN." if rek else "."
        return s

    sk = p["sub_kegiatan_kode"]
    rpt = penandaan_dari(p["sumber_dana_kode"])
    if rpt:
        nama = rpt["penandaan"]
        sub, rek, _ = info(nama)
        if sk not in sub:
            # rincian yang memakai sumber dana PRA-RKA (tanpa sumber dana sendiri)
            ikut = [r for r in rinci if not r["sumber_dana_kode"]]
            salah = [r for r in ikut if r["rekening_kode"] not in rek]
            if not rek or not ikut:
                temuan(f"Sumber dana {nama} tidak boleh mendanai sub kegiatan ini. {alasan(nama)}",
                       "Sumber Pendanaan", "sumberDana", nama)
            else:
                for r in salah:
                    temuan(f"Rekening {r['rekening_kode']} tidak boleh didanai {nama} pada sub kegiatan ini. {alasan(nama)}",
                           r["uraian"], f"rincian:{r['id']}", nama)
    for r in rinci:
        rr = penandaan_dari(r["sumber_dana_kode"])
        if rr:
            sub, rek, _ = info(rr["penandaan"])
            if sk not in sub and r["rekening_kode"] not in rek:
                temuan(f"Sumber dana rincian {rr['penandaan']} tidak boleh mendanai sub kegiatan ini. {alasan(rr['penandaan'])}",
                       r["uraian"], f"rincian:{r['id']}", rr["penandaan"])
    return out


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
    # penanda tangan RKA = Kepala SKPD yang menyetujui (D44); tidak lagi dipilih operator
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

    # PAGU (D45/D48): bidang menyusun setelah BAPPERIDA menetapkan pagu SKPD. Pesan pra-cek terlihat
    # operator, jadi tanpa angka; batas total ditegakkan saat Kepala SKPD menyetujui (web/src/lib/pagu.ts)
    if conn.execute("SELECT 1 FROM pagu_skpd WHERE tahun=%s AND skpd_id=%s", (p["tahun"], p["skpd_id"])).fetchone() is None:
        tambah("E", "Pagu SKPD belum ditetapkan BAPPERIDA.", "Pagu", "rincian", "PAGU")

    klp += cek_penandaan(conn, p, rinci)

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
