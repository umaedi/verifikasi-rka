"""
Bandingkan PRA-RKA yang sudah disetujui (bentuk pra_rka_doc.bentuk_doc) dengan hasil
ekstraksi cetakan RKA SIPD (ekstraksi_sipd.extract, profil RKA). Hanya kondisi
"setelah" yang dipakai: RKA murni hanya punya satu set kolom.

Tingkat selisih:
  E  angka/kode berbeda atau item hilang/tambahan -> status TIDAK_SESUAI
  W  teks berbeda (sumber dana, indikator) -> tetap SESUAI, ditampilkan sebagai catatan
"""
import re
from collections import defaultdict


def norm(t):
    """Teks untuk dibandingkan: huruf kecil, spasi tunggal, tanpa ':' di depan."""
    t = re.sub(r"^\s*:\s*", "", str(t or ""))
    return re.sub(r"\s+", " ", t).strip().casefold()


def norm_satuan(t):
    t = norm(t).replace(" x ", " / ")
    return re.sub(r"\s*/\s*", " / ", t)


def _rp(v):
    return "-" if v is None else "Rp" + f"{int(v):,}".replace(",", ".")


def _item_aktif(it):
    s = it.get("setelah")
    return bool(s) and not (not s.get("jumlah") and s.get("volume") is None)


def bandingkan(pra, sipd, skpd_kode_dummy=False):
    """Kembalikan {"selisih": [...], "ringkasan": {...}}."""
    out = []

    def tambah(level, bagian, pesan, nilai_pra=None, nilai_sipd=None):
        out.append({"level": level, "bagian": bagian, "pesan": pesan,
                    "pra": None if nilai_pra is None else str(nilai_pra),
                    "sipd": None if nilai_sipd is None else str(nilai_sipd)})

    hp, hs = pra["header"], sipd["header"]
    # ---- kepala dokumen
    kode_p, kode_s = hp.get("Sub Kegiatan", {}).get("kode"), hs.get("Sub Kegiatan", {}).get("kode")
    if kode_p != kode_s:
        tambah("E", "Kepala", "Sub kegiatan pada cetakan SIPD berbeda dengan PRA-RKA.", kode_p, kode_s)
    if not skpd_kode_dummy:
        op, os_ = hp.get("Organisasi", {}).get("kode"), hs.get("Organisasi", {}).get("kode")
        if op and os_ and op != os_:
            tambah("E", "Kepala", "Kode unit organisasi berbeda.", op, os_)
    sp, ss = hp.get("Sumber Pendanaan", {}).get("nilai"), hs.get("Sumber Pendanaan", {}).get("nilai")
    if sp and norm(sp) != norm(ss):
        tambah("W", "Kepala", "Sumber pendanaan berbeda.", sp, ss)

    # ---- total
    tp, ts = pra["total"].get("sub_kegiatan_setelah"), sipd["total"].get("sub_kegiatan_setelah")
    if tp != ts:
        tambah("E", "Total", f"Jumlah anggaran sub kegiatan berbeda ({_rp(ts)} di SIPD, {_rp(tp)} di PRA-RKA).", _rp(tp), _rp(ts))

    # ---- indikator (teks)
    ind_s = {r["level"]: r for r in sipd["indikator"]}
    for r in pra["indikator"]:
        if r["level"] == "masukan":
            continue
        s = ind_s.get(r["level"])
        if s is None:
            tambah("W", "Indikator", f"Indikator {r['label']} tidak terbaca di cetakan SIPD.")
            continue
        for kol, nama in (("tu_setelah", "tolok ukur"), ("target_setelah", "target")):
            if norm(r[kol]) != norm(s.get(kol)):
                tambah("W", "Indikator", f"{r['label']}: {nama} berbeda.", r[kol], s.get(kol))

    # ---- rekening (sub rincian objek = rekening terdalam yang memuat item)
    def daun(doc):
        nilai = defaultdict(int)
        for it in doc["item"]:
            if _item_aktif(it):
                nilai[it["rekening"]] += it["setelah"].get("jumlah") or 0
        return nilai
    rp_, rs_ = daun(pra), daun(sipd)
    for k in sorted(set(rp_) | set(rs_), key=lambda k: [int(x) if x.isdigit() else 0 for x in k.split(".")]):
        if k not in rs_:
            tambah("E", "Rekening", f"Rekening {k} ada di PRA-RKA tetapi tidak ada di SIPD.", _rp(rp_[k]), None)
        elif k not in rp_:
            tambah("E", "Rekening", f"Rekening {k} ada di SIPD tetapi tidak ada di PRA-RKA.", None, _rp(rs_[k]))
        elif rp_[k] != rs_[k]:
            tambah("E", "Rekening", f"Nilai rekening {k} berbeda.", _rp(rp_[k]), _rp(rs_[k]))

    # ---- item: pasangkan per (rekening, uraian, spesifikasi), lalu (rekening, uraian)
    sisa = defaultdict(list)
    for it in sipd["item"]:
        if _item_aktif(it):
            sisa[(it["rekening"], norm(it["uraian"]), norm(it.get("spesifikasi")))].append(it)
    cocok = 0
    belum = []
    for it in (x for x in pra["item"] if _item_aktif(x)):
        k = (it["rekening"], norm(it["uraian"]), norm(it.get("spesifikasi")))
        if sisa.get(k):
            _beda_item(it, sisa[k].pop(0), tambah)
            cocok += 1
        else:
            belum.append(it)
    for it in belum:
        cand = next((k for k, v in sisa.items() if v and k[0] == it["rekening"] and k[1] == norm(it["uraian"])), None)
        label = f"{it['rekening']} · {it['uraian']}"
        if cand:
            s = sisa[cand].pop(0)
            tambah("E", "Item", f"{label}: spesifikasi berbeda.", it.get("spesifikasi"), s.get("spesifikasi"))
            _beda_item(it, s, tambah)
            cocok += 1
        else:
            tambah("E", "Item", f"{label}: tidak ditemukan di cetakan SIPD.", _rp(it["setelah"]["jumlah"]), None)
    for lst in sisa.values():
        for s in lst:
            tambah("E", "Item", f"{s['rekening']} · {s['uraian']}: ada di SIPD tetapi tidak ada di PRA-RKA.",
                   None, _rp(s["setelah"].get("jumlah")))

    n_pra = sum(1 for x in pra["item"] if _item_aktif(x))
    ringkasan = {"E": sum(1 for x in out if x["level"] == "E"), "W": sum(1 for x in out if x["level"] == "W"),
                 "item_cocok": cocok, "item_pra": n_pra,
                 "item_sipd": sum(1 for x in sipd["item"] if _item_aktif(x)),
                 "total_pra": tp, "total_sipd": ts}
    return {"selisih": out, "ringkasan": ringkasan}


def _beda_item(p, s, tambah):
    a, b = p["setelah"], s["setelah"]
    label = f"{p['rekening']} · {p['uraian']}"
    if a.get("volume") is not None and b.get("volume") is not None and abs(a["volume"] - b["volume"]) > 1e-6:
        tambah("E", "Item", f"{label}: volume/koefisien berbeda.", a.get("koefisien"), b.get("koefisien"))
    if norm_satuan(a.get("satuan")) != norm_satuan(b.get("satuan")):
        tambah("E", "Item", f"{label}: satuan berbeda.", a.get("satuan"), b.get("satuan"))
    if a.get("harga") != b.get("harga"):
        tambah("E", "Item", f"{label}: harga satuan berbeda.", _rp(a.get("harga")), _rp(b.get("harga")))
    if (a.get("ppn_persen") or 0) != (b.get("ppn_persen") or 0):
        tambah("E", "Item", f"{label}: PPN berbeda.", f"{a.get('ppn_persen') or 0:g}%", f"{b.get('ppn_persen') or 0:g}%")
    if a.get("jumlah") != b.get("jumlah"):
        tambah("E", "Item", f"{label}: jumlah berbeda.", _rp(a.get("jumlah")), _rp(b.get("jumlah")))
