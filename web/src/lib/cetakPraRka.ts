import "server-only";
import { labelTahap } from "./tahap";
import { prisma } from "./db";
import { BULAN } from "./praRkaHitung";
import type { PraRkaView, RincianView } from "./praRkaData";

/**
 * Baris tabel belanja sesuai cetakan RKA-Belanja SKPD SIPD (murni):
 * rekening berjenjang 5 > 5.1 > ... > sub rincian objek, lalu [ # ] kelompok,
 * [ - ] sub kelompok, dan item. Nilai rekening/kelompok = jumlah item di bawahnya.
 */
export type BarisBelanja =
  | { tipe: "rekening"; kode: string; uraian: string; jumlah: number; level: number }
  | { tipe: "kelompok"; teks: string; sumberDana: string | null; jumlah: number }
  | { tipe: "sub"; teks: string; jumlah: number }
  | { tipe: "item"; uraian: string; spesifikasi: string | null; koefisien: string; volume: number; satuan: string; harga: number; ppn: number; jumlah: number };

function awalan(kode: string) {
  const s = kode.split(".");
  return s.map((_, i) => s.slice(0, i + 1).join("."));
}

export async function barisBelanja(rincian: RincianView[], sumberDana: string | null = null): Promise<BarisBelanja[]> {
  const semua = [...new Set(rincian.flatMap((r) => awalan(r.rekeningKode)))];
  const nama = Object.fromEntries(
    (await prisma.masterRekening.findMany({ where: { kode: { in: semua } }, select: { kode: true, uraian: true } }))
      .map((r) => [r.kode, r.uraian]),
  );
  const total = new Map<string, number>();
  for (const r of rincian) for (const k of awalan(r.rekeningKode)) total.set(k, (total.get(k) ?? 0) + r.jumlah);

  // urut kode rekening (seperti SIPD); urutan isian dipertahankan di dalam rekening
  const perRek = new Map<string, RincianView[]>();
  for (const r of [...rincian].sort((a, b) => a.rekeningKode.localeCompare(b.rekeningKode, "en", { numeric: true }))) {
    perRek.set(r.rekeningKode, [...(perRek.get(r.rekeningKode) ?? []), r]);
  }

  const out: BarisBelanja[] = [];
  const sudah = new Set<string>();
  for (const [rek, items] of perRek) {
    for (const k of awalan(rek)) {
      if (sudah.has(k)) continue;
      sudah.add(k);
      out.push({ tipe: "rekening", kode: k, uraian: nama[k] ?? (k === rek ? items[0].rekeningUraian : ""), jumlah: total.get(k)!, level: k.split(".").length });
    }
    // kelompok & sub kelompok menurut kemunculan pertama
    const grup = new Map<string, Map<string, RincianView[]>>();
    for (const r of items) {
      const g = grup.get(r.kelompok ?? "") ?? new Map<string, RincianView[]>();
      g.set(r.subKelompok ?? "", [...(g.get(r.subKelompok ?? "") ?? []), r]);
      grup.set(r.kelompok ?? "", g);
    }
    for (const [kel, subs] of grup) {
      const jk = [...subs.values()].flat().reduce((s, r) => s + r.jumlah, 0);
      if (kel) out.push({ tipe: "kelompok", teks: `[ # ] ${kel}`, sumberDana, jumlah: jk });
      for (const [sub, rs] of subs) {
        if (sub) out.push({ tipe: "sub", teks: `[ - ] ${sub}`, jumlah: rs.reduce((s, r) => s + r.jumlah, 0) });
        for (const r of rs) {
          out.push({
            tipe: "item", uraian: r.uraian, spesifikasi: r.spesifikasi,
            // gaya SIPD: volume total + satuan gabungan, mis. "12 Orang / Kali"
            koefisien: `${angka(r.volume, 0)} ${r.satuan.replace(/ x /g, " / ")}`.trim(),
            volume: r.volume, satuan: r.satuan.replace(/ x /g, " / "), harga: r.harga, ppn: r.ppnPersen, jumlah: r.jumlah,
          });
        }
      }
    }
  }
  return out;
}

/** Angka gaya cetakan SIPD: 49.000,00 */
export function angka(v: number, desimal = 2) {
  return new Intl.NumberFormat("id-ID", { minimumFractionDigits: desimal, maximumFractionDigits: Math.max(desimal, 4) }).format(v);
}

export function rp(v: number | null | undefined) {
  return v == null ? "Rp. 0,00" : `Rp. ${angka(v)}`;
}

export function waktuPelaksanaan(d: Pick<PraRkaView, "waktuMulai" | "waktuSelesai">) {
  const m = d.waktuMulai ? BULAN[d.waktuMulai - 1] : null;
  const s = d.waktuSelesai ? BULAN[d.waktuSelesai - 1] : null;
  return m && s ? `${m} s.d ${s}` : m ?? s ?? "-";
}

export function hierarkiDari(d: PraRkaView, label: string) {
  const h = d.hierarki.find((x) => x.label === label);
  return h ? `${h.kode} ${h.uraian}` : "-";
}

/** Data cetak lengkap: isian, baris belanja, tanda tangan versi berjalan, catatan persetujuan. */
export async function dataCetak(d: PraRkaView) {
  const [baris, ttd, riwayat, kepalaAkun] = await Promise.all([
    barisBelanja(d.rincian, d.sumberDanaUraian),
    prisma.praRkaTandaTangan.findMany({
      where: { praRkaId: d.id, versi: d.versi }, orderBy: { createdAt: "asc" },
      select: { id: true, tahap: true, nama: true, nip: true, jabatan: true, snapshotSha256: true, createdAt: true },
    }),
    prisma.praRkaRiwayat.findMany({ where: { praRkaId: d.id, versi: d.versi, aksi: "setujui" }, orderBy: { createdAt: "asc" } }),
    // sebelum disetujui Kepala SKPD: nama penanda tangan dari akun Kepala SKPD aktif (tanpa tanda tangan)
    prisma.user.findFirst({ where: { role: "kepala_skpd", skpdId: d.skpd.id, aktif: true }, select: { nama: true, nip: true, jabatan: true } }),
  ]);
  // tanda tangan terakhir per tahap (pengajuan ulang membuat versi baru, jadi umumnya satu)
  const perTahap = new Map(ttd.map((t) => [t.tahap, t]));
  return {
    baris,
    // D44: Kepala SKPD menandatangani saat menyetujui; "SKPD" = tanda tangan pengajuan alur lama
    skpdTtd: perTahap.get("KEPALA_SKPD") ?? perTahap.get("SKPD") ?? null,
    kepalaAkun,
    pemeriksa: ["KEPALA_BIDANG", "BAPPERIDA", "BPKAD"].map((t) => ({ tahap: t, label: labelTahap(t), ttd: perTahap.get(t) ?? null })),
    catatanPersetujuan: riwayat.filter((r) => r.catatan).map((r) => r.catatan!),
    tanggalSetuju: riwayat.at(-1)?.createdAt ?? null,
    snapshotSha256: (perTahap.get("KEPALA_SKPD") ?? perTahap.get("SKPD") ?? ttd[0])?.snapshotSha256 ?? null,
  };
}
