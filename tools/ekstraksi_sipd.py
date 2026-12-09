"""
Ekstraksi dokumen anggaran cetakan SIPD berbasis sel tabel.

SIPD menggambar setiap sel tabel sebagai kotak, sehingga pdfplumber dapat
membaca tabel per sel: teks yang terbungkus beberapa baris (uraian panjang,
koefisien "5 Orang x 12 Bulan", judul kolom) tetap berada di selnya. Kolom
dipetakan dari judul kolom, bukan koordinat.

Profil (dipilih pengguna saat unggah, bukan dideteksi):
  DPA  DPA, Perubahan DPA, DPPA pergeseran: header satu sel "Label : nilai",
       angka "Rp1.000,00", negatif "( Rp1.000,00 )", ada rencana realisasi.
  RKA  RKA-Belanja SKPD (murni/perubahan): header dua sel [label, ": nilai"],
       angka "1.000,00", PPN "-" berarti nihil, tanpa rencana realisasi.

Keluaran extract() berbentuk dict yang dipakai verify_dppa.validate().
"""
import os
import re
from datetime import date

import pdfplumber

BULAN = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus",
         "september", "oktober", "november", "desember"]
LEVEL_IND = ("capaian", "masukan", "keluaran", "hasil")
REK_RE = re.compile(r"^\d(?:\.\d{1,5}){0,5}$")
KODE_URAIAN_RE = re.compile(r"^([\dX]+(?:\.[\dX]+)*)\s*(?:-\s+)?(.*)$")

# label header di dokumen -> nama kanonis yang dipakai rule engine
PROFIL = {
    "DPA": {
        "nama": "DPA / Perubahan DPA / DPPA",
        "label": {
            "Nomor DPA": "Nomor DPA", "Nomor DPPA": "Nomor DPPA",
            "Urusan Pemerintahan": "Urusan Pemerintahan", "Bidang Urusan": "Bidang Urusan",
            "Program": "Program", "Kegiatan": "Kegiatan", "Organisasi": "Organisasi",
            "Unit": "Unit", "Alokasi Tahun -1": "Alokasi Tahun -1", "Alokasi Tahun": "Alokasi Tahun",
            "Alokasi Tahun + 1": "Alokasi Tahun + 1", "Sub Kegiatan": "Sub Kegiatan",
            "Sumber Pendanaan": "Sumber Pendanaan", "Lokasi": "Lokasi",
            "Keluaran Sub Kegiatan": "Keluaran Sub Kegiatan",
            "Waktu Pelaksanaan": "Waktu Pelaksanaan", "Keterangan": "Keterangan",
        },
        "realisasi": True,
    },
    "RKA": {
        "nama": "RKA-Belanja SKPD",
        "label": {
            "Urusan Pemerintahan": "Urusan Pemerintahan", "Bidang Urusan": "Bidang Urusan",
            "Unit Organisasi": "Organisasi", "Sub Unit Organisasi": "Unit",
            "Program": "Program", "Kegiatan": "Kegiatan", "Sub Kegiatan": "Sub Kegiatan",
            "Sumber Pendanaan": "Sumber Pendanaan", "Lokasi": "Lokasi",
            "Keluaran Sub Kegiatan": "Keluaran Sub Kegiatan",
            "Waktu Pelaksanaan": "Waktu Pelaksanaan", "Keterangan": "Keterangan",
            # "Alokasi <tahun>" dipetakan relatif terhadap tahun anggaran (lihat _alokasi_rka)
        },
        "realisasi": False,
    },
}
# isian kanonis wajib; Organisasi & Alokasi Tahun hanya terpetakan bila label khas profil
# ditemukan (DPA: "Organisasi", "Alokasi Tahun"; RKA: "Unit Organisasi", "Alokasi <tahun>"),
# sehingga jenis dokumen yang salah pilih berhenti di sini, tidak diekstrak setengah
WAJIB = ("Urusan Pemerintahan", "Bidang Urusan", "Program", "Kegiatan", "Sub Kegiatan",
         "Organisasi", "Alokasi Tahun")
BERKODE = ("Urusan Pemerintahan", "Bidang Urusan", "Program", "Kegiatan", "Organisasi", "Unit",
           "Sub Kegiatan")


class EkstraksiError(Exception):
    """Dokumen tidak dapat diekstrak dengan profil yang dipilih; pesan untuk pengguna."""


# ------------------------------------------------------------------ util angka
def rupiah(s):
    """'Rp27.300.000,00' / '27.300.000,00' / '( Rp1,00 )' / '-1,00' -> integer rupiah.
    '-' atau sel kosong -> None."""
    if s is None:
        return None
    s = s.strip()
    neg = s.startswith("-") or s.startswith("(")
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


def volume(koef):
    """'5 Orang x 12 Bulan' -> 60.0; '-' atau tanpa angka -> None."""
    nums = re.findall(r"\d[\d.,]*", koef or "")
    if not nums:
        return None
    v = 1.0
    for n in nums:
        v *= angka(n) or 0
    return v


def ppn_persen(s):
    """'11%' -> 11.0; '-' (nihil, format RKA) -> 0.0; kosong -> None."""
    s = (s or "").strip()
    if not s:
        return None
    if s == "-":
        return 0.0
    m = re.match(r"^(\d+(?:[.,]\d+)?)\s*%$", s)
    if not m:
        raise EkstraksiError(f"Nilai PPN '{s}' tidak dikenali (harus berupa persen, mis. '11%').")
    return float(m.group(1).replace(",", "."))


def sel(c):
    """Teks sel dengan baris digabung spasi."""
    return re.sub(r"\s+", " ", (c or "").replace("\n", " ")).strip()


def parse_tanggal(teks):
    m = re.search(r"tanggal\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})", teks, re.I)
    if not m or m.group(2).lower() not in BULAN:
        return None
    return date(int(m.group(3)), BULAN.index(m.group(2).lower()) + 1, int(m.group(1)))


# ------------------------------------------------------------------ tabel
class Sel:
    """Satu sel tabel: teks mentah (baris dipisah newline) dan rentang horizontal."""
    __slots__ = ("t", "x0", "x1")

    def __init__(self, t, x0, x1):
        self.t, self.x0, self.x1 = t or "", x0, x1

    @property
    def teks(self):
        return sel(self.t)

    @property
    def cx(self):
        return (self.x0 + self.x1) / 2


HURUF_MAKS = 30  # pt; isi cetakan SIPD 6–14 pt


def tabel_halaman(pdf):
    """[(no_halaman, rows)] semua tabel bergaris; rows = [[Sel]] tanpa sel gabungan (None).
    Grid sel SIPD tidak selalu sejajar antar baris, jadi sel dipetakan ke kolom lewat
    posisi horizontalnya, bukan nomor kolom grid."""
    out = []
    for i, page in enumerate(pdf.pages):
        # huruf sangat besar = tanda air/stempel (mis. "DRAF PRA-RKA"), bukan isi sel
        page = page.filter(lambda o: o.get("object_type") != "char" or o.get("size", 0) < HURUF_MAKS)
        for t in sorted(page.find_tables(), key=lambda t: t.bbox[1]):
            rows = []
            for row, teks in zip(t.rows, t.extract()):
                rows.append([Sel(tx, bb[0], bb[2]) for bb, tx in zip(row.cells, teks) if bb is not None])
            if rows:
                out.append((i + 1, rows))
    return out


def _isi(row):
    return [c for c in row if c.teks]


def _di(row, rentang, kiri=False):
    """Gabungan teks mentah sel yang titik tengahnya (atau tepi kirinya, untuk kolom teks
    yang selnya bisa digabung melebar ke kanan) berada dalam rentang (x0, x1)."""
    return "\n".join(c.t for c in row if c.t and rentang[0] <= (c.x0 + 0.5 if kiri else c.cx) < rentang[1])


# ------------------------------------------------------------------ header
def _baris_header(row):
    """Sel header -> (label, nilai). DPA: ['Label : nilai']; RKA: ['Label', ': nilai']."""
    isi = _isi(row)
    if not isi or len(isi) > 2:
        return None
    teks = sel(" ".join(c.t for c in isi))
    m = re.match(r"^([A-Za-z][A-Za-z .+\-0-9]*?)\s*:\s*(.*)$", teks)
    return (m.group(1).strip(), m.group(2).strip()) if m else None


def _alokasi_rka(label, tahun):
    m = re.match(r"^Alokasi (\d{4})$", label)
    if not m:
        return None
    return {tahun - 1: "Alokasi Tahun -1", tahun: "Alokasi Tahun", tahun + 1: "Alokasi Tahun + 1"}.get(int(m.group(1)))


def extract_header(tabel, prof, doc):
    h = doc["header"]
    for pno, rows in tabel:
        for row in rows:
            lv = _baris_header(row)
            if not lv:
                continue
            label, nilai = lv
            kanon = prof["label"].get(label)
            if kanon is None and doc["jenis"] == "RKA":
                kanon = _alokasi_rka(label, doc["tahun_anggaran"])
            if kanon and kanon not in h:
                h[kanon] = {"nilai": nilai, "halaman": pno}
    hilang = [k for k in WAJIB if k not in h]
    if hilang:
        raise EkstraksiError(
            f"Isian {', '.join(hilang)} tidak ditemukan dengan format {prof['nama']} "
            f"(tahun anggaran {doc['tahun_anggaran']}). Pastikan berkas adalah rincian belanja satu "
            "sub kegiatan dan jenis dokumen yang dipilih sesuai; bila salah, hapus dokumen ini lalu "
            "unggah ulang.")
    for k in BERKODE:
        if k in h:
            m = KODE_URAIAN_RE.match(h[k]["nilai"])
            if m:
                h[k]["kode"], h[k]["uraian"] = m.group(1), m.group(2).strip()
    for k in ("Alokasi Tahun -1", "Alokasi Tahun", "Alokasi Tahun + 1"):
        if k in h:
            h[k]["rupiah"] = rupiah(h[k]["nilai"])


# ------------------------------------------------------------------ indikator
TOLAK_RE = re.compile(r"^To[lk][ao]k Ukur")


def extract_indikator(tabel, doc):
    """Tabel indikator: rentang kolom tolak ukur & target diambil dari baris judul kolom."""
    for pno, rows in tabel:
        # perubahan: dua set (Sebelum/Sesudah); murni: satu set
        hdr = next((i for i, r in enumerate(rows) if sum(1 for c in r if TOLAK_RE.match(c.teks)) in (1, 2)
                    and any(c.teks.startswith("Target") for c in r)), None)
        if hdr is None:
            continue
        tu = sorted([(c.x0, c.x1) for c in rows[hdr] if TOLAK_RE.match(c.teks)])
        tg = sorted([(c.x0, c.x1) for c in rows[hdr] if c.teks.startswith("Target")])
        if len(tg) != len(tu):
            raise EkstraksiError(f"Tabel indikator hal. {pno}: kolom Target tidak lengkap.")
        if len(tu) == 1:  # murni: hanya kondisi "setelah"
            tu, tg = [None, tu[0]], [None, tg[0]]
        for r in rows[hdr + 1:]:
            if not r:
                continue
            label = r[0].teks
            level = next((lv for lv in LEVEL_IND if label.lower().startswith(lv)), None)
            if level is None:
                continue
            val = lambda rg: None if rg is None else re.sub(r"^:\s*", "", sel(_di(r, rg)))  # noqa: E731  (RKA: ": Jumlah ...")
            doc["indikator"].append({
                "label": label, "level": level, "halaman": pno,
                "tu_sebelum": val(tu[0]), "target_sebelum": val(tg[0]),
                "tu_setelah": val(tu[1]), "target_setelah": val(tg[1])})
    seen = {}
    for r in doc["indikator"]:  # tabel indikator bisa terulang di halaman lanjutan
        seen.setdefault(r["level"], r)
    doc["indikator"] = list(seen.values())


# ------------------------------------------------------------------ belanja
NAMA_KOLOM = {"Koefisien": "koefisien", "Satuan": "satuan", "Harga": "harga", "PPN": "ppn",
              "Jumlah": "jumlah"}


def _kolom_belanja(rows):
    """Cari baris judul kolom -> (idx_baris, peta rentang x). Perubahan/DPA: Koefisien..Jumlah
    dua kali (sebelum/setelah) + Bertambah; RKA murni: satu set, Jumlah di baris judul atas."""
    for i, r in enumerate(rows):
        n = sum(1 for c in r if c.teks.startswith("Koefisien"))
        if n == 1:
            return i, _kolom_murni(rows, i)
        if n != 2:
            continue
        peta = {"sebelum": {}, "setelah": {}}
        for c in sorted(r, key=lambda c: c.x0):
            for awal, nama in NAMA_KOLOM.items():
                if c.teks.startswith(awal):
                    sisi = "sebelum" if nama not in peta["sebelum"] else "setelah"
                    peta[sisi][nama] = (c.x0, c.x1)
        for sisi in ("sebelum", "setelah"):
            if set(peta[sisi]) != set(NAMA_KOLOM.values()):
                raise EkstraksiError(f"Judul kolom rincian belanja ({sisi}) tidak lengkap: {sorted(peta[sisi])}.")
        atas = [c for k in range(i) for c in rows[k]]
        kode = next((c for c in atas if c.teks.startswith("Kode Rekening")), None)
        uraian = next((c for c in atas if c.teks.startswith("Uraian")), None)
        selisih = next((c for c in atas if c.teks.startswith("Bertambah")), None)
        if not (kode and uraian and selisih):
            raise EkstraksiError("Judul kolom Kode Rekening / Uraian / Bertambah pada rincian belanja tidak ditemukan.")
        kiri = min(peta["sebelum"]["koefisien"][0], uraian.x1)
        peta["kode"] = (kode.x0 - 1, uraian.x0)
        peta["uraian"] = (uraian.x0, kiri)
        peta["selisih"] = (selisih.x0, selisih.x1 + 1)
        return i, peta
    return None, None


def _kolom_murni(rows, i):
    setelah = {}
    for c in rows[i]:
        for awal, nama in NAMA_KOLOM.items():
            if c.teks.startswith(awal) and nama not in setelah:
                setelah[nama] = (c.x0, c.x1)
    atas = [c for k in range(i) for c in rows[k]]
    kode = next((c for c in atas if c.teks.startswith("Kode Rekening")), None)
    uraian = next((c for c in atas if c.teks.startswith("Uraian")), None)
    if "jumlah" not in setelah:
        jml = next((c for c in reversed(atas) if c.teks.startswith("Jumlah")), None)
        if jml:
            setelah["jumlah"] = (jml.x0, jml.x1)
    if set(setelah) != set(NAMA_KOLOM.values()):
        raise EkstraksiError(f"Judul kolom rincian belanja tidak lengkap: {sorted(setelah)}.")
    if not (kode and uraian):
        raise EkstraksiError("Judul kolom Kode Rekening / Uraian pada rincian belanja tidak ditemukan.")
    return {"sebelum": None, "setelah": setelah, "selisih": None,
            "kode": (kode.x0 - 1, uraian.x0), "uraian": (uraian.x0, min(setelah["koefisien"][0], uraian.x1))}


TOTAL_RE = re.compile(r"^Jumlah( Anggaran Sub Kegiatan)?\s*(Sebelum\s*)?:?$")


def extract_belanja(tabel, doc):
    peta = None
    pending = None  # baris item yang terpotong pergantian halaman (uraian tanpa angka)
    for pno, rows in tabel:
        # halaman lanjutan SIPD mengulang judul kolom; tabel tanpa judul kolom setelah
        # tabel rincian dimulai dianggap lanjutan dengan susunan kolom yang sama
        i, p = _kolom_belanja(rows)
        if p is not None:
            peta, rows = p, rows[i + 1:]
        elif peta is None:
            continue
        for urut, r in enumerate(rows):
            kode, ur = sel(_di(r, peta["kode"], kiri=True)), _di(r, peta["uraian"], kiri=True)
            pos = {"halaman": pno, "baris": urut}
            jml = {s: rupiah(_di(r, peta[s]["jumlah"])) if peta[s] else None for s in ("sebelum", "setelah")}
            murni = peta["sebelum"] is None
            if any(c.teks.startswith("Jumlah Anggaran Sub Kegiatan") or (murni and TOTAL_RE.match(c.teks)) for c in r):
                doc["murni"] = murni
                doc["total"].update({"sub_kegiatan_sebelum": jml["sebelum"],
                                     "sub_kegiatan_setelah": jml["setelah"], "halaman": pno})
                peta = None
                break
            if REK_RE.match(kode):
                doc["rekening"].append({"kode": kode, "uraian": sel(ur), **pos,
                                        "sebelum": jml["sebelum"], "setelah": jml["setelah"],
                                        "selisih": rupiah(_di(r, peta["selisih"])) if peta["selisih"] else None})
                continue
            baris = [ln.strip() for ln in ur.split("\n") if ln.strip()]
            if not baris:
                if pending is None:
                    continue
                baris = pending["baris"]
            if baris[0].startswith("[ #") or baris[0].startswith("[ -"):
                for ln in baris:
                    m = re.match(r"^Sumber Dana\s*:\s*(.+)$", ln)
                    if m:
                        doc["sumber_dana_rincian"].append({"nilai": m.group(1).strip(), **pos})
                continue
            ada_angka = any(sel(_di(r, peta[s][k])) for s in ("sebelum", "setelah") if peta[s]
                            for k in ("koefisien", "harga", "jumlah"))
            if not ada_angka:
                pending = {"baris": baris}
                continue
            pending = None
            idx = next((n for n, ln in enumerate(baris) if re.match(r"^Spesifikasi\s*:", ln)), len(baris))
            spes = " ".join(baris[idx:])
            it = {"uraian": " ".join(baris[:idx]), **pos,
                  "rekening": doc["rekening"][-1]["kode"] if doc["rekening"] else "",
                  "spesifikasi": re.sub(r"^Spesifikasi\s*:\s*", "", spes).strip() or None,
                  "selisih": rupiah(_di(r, peta["selisih"])) if peta["selisih"] else None}
            for s in ("sebelum", "setelah"):
                c = peta[s]
                if c is None:
                    it[s] = None
                    continue
                koef = sel(_di(r, c["koefisien"]))
                it[s] = {"koefisien": koef, "volume": volume(koef),
                         "satuan": sel(_di(r, c["satuan"])),
                         "harga": rupiah(_di(r, c["harga"])),
                         "ppn_persen": ppn_persen(_di(r, c["ppn"])),
                         "jumlah": rupiah(_di(r, c["jumlah"]))}
            doc["item"].append(it)


# ------------------------------------------------------------------ realisasi
def extract_realisasi(tabel, doc):
    for pno, rows in tabel:
        for r in rows:
            isi = [c.teks for c in _isi(r)]
            if len(isi) < 2:
                continue
            if isi[0].lower() in BULAN:
                doc["realisasi"][isi[0].lower()] = rupiah(isi[1])
                doc["realisasi_halaman"] = pno
            elif isi[0] == "Jumlah" and doc["realisasi"]:
                doc["total"]["realisasi_jumlah"] = rupiah(isi[1])


# ------------------------------------------------------------------ kualitas
def periksa(doc):
    """Konsistensi internal hasil ekstraksi. Cetakan SIPD dihitung oleh sistem, jadi
    ketidakcocokan di sini hampir pasti salah baca; daftar masalah kosong = lolos."""
    m = []
    if not doc["rekening"]:
        m.append("tidak ada baris rekening yang terbaca")
    if not doc["item"]:
        m.append("tidak ada rincian item belanja yang terbaca")
    if "sub_kegiatan_setelah" not in doc["total"]:
        m.append("baris 'Jumlah Anggaran Sub Kegiatan' tidak ditemukan")
    if len(doc["indikator"]) < 4:
        m.append(f"indikator kinerja hanya {len(doc['indikator'])} dari 4 level")
    reks = {r["kode"]: r for r in doc["rekening"]}
    for s in (("setelah",) if doc.get("murni") else ("sebelum", "setelah")):
        top = [r for k, r in reks.items() if "." not in k]
        tot = doc["total"].get(f"sub_kegiatan_{s}")
        if top and tot is not None and sum(r[s] or 0 for r in top) != tot:
            m.append(f"total rekening ({s}) tidak sama dengan jumlah anggaran sub kegiatan")
        daun = [k for k in reks if not any(c.startswith(k + ".") for c in reks)]
        for k in daun:
            item = sum((it[s] or {}).get("jumlah") or 0 for it in doc["item"] if it["rekening"] == k)
            if reks[k][s] is not None and item != reks[k][s]:
                m.append(f"jumlah item rekening {k} ({s}) tidak sama dengan nilai rekening")
    return m


# ------------------------------------------------------------------ utama
def extract(pdf_path, jenis, tahun_anggaran):
    if jenis not in PROFIL:
        raise ValueError(f"jenis dokumen '{jenis}' tidak dikenal; pilihan: {', '.join(PROFIL)}")
    prof = PROFIL[jenis]
    doc = {"file": os.path.basename(pdf_path), "jenis": jenis, "profil": prof["nama"],
           "tahun_anggaran": tahun_anggaran, "header": {}, "indikator": [], "rekening": [],
           "item": [], "sumber_dana_rincian": [], "total": {}, "realisasi": {}, "tanggal": None,
           "halaman": 0, "text_layer": True, "metode": "lokal-sel"}
    with pdfplumber.open(pdf_path) as pdf:
        doc["halaman"] = len(pdf.pages)
        if sum(len(p.chars) for p in pdf.pages) < 100:
            doc["text_layer"] = False
            return doc
        teks = "\n".join(p.extract_text() or "" for p in pdf.pages)
        doc["judul"] = " ".join(teks.split("\n")[:3])
        m = re.search(r"tahun\s+anggaran\s+(\d{4})", teks, re.I)
        if m and int(m.group(1)) != tahun_anggaran:
            raise EkstraksiError(
                f"Tahun anggaran yang dipilih ({tahun_anggaran}) berbeda dengan kop dokumen "
                f"(Tahun Anggaran {m.group(1)}). Hapus dokumen ini lalu unggah ulang dengan tahun yang sesuai.")
        tabel = tabel_halaman(pdf)
    extract_header(tabel, prof, doc)
    extract_indikator(tabel, doc)
    extract_belanja(tabel, doc)
    if prof["realisasi"]:
        extract_realisasi(tabel, doc)
        doc["tanggal"] = parse_tanggal(teks)
    doc["masalah"] = periksa(doc)
    if not m:
        doc["masalah"].append("tahun anggaran tidak tercantum di kop dokumen; dipakai tahun pilihan pengguna")
    return doc
