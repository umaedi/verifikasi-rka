"use server";

import { revalidatePath } from "next/cache";
import { audit, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rupiah } from "@/lib/format";
import { ringkasPagu } from "@/lib/pagu";
import { TAHUN_PRA_RKA } from "@/lib/praRka";

export type HasilPagu = { galat?: string; ok?: string; peringatan?: string } | null;

const MAKS = 1_000_000_000_000_000; // Rp1.000 triliun: batas wajar, juga aman untuk Number

/** "1.250.000" / "1250000" -> 1250000; "" -> null; selain itu NaN. */
function rupiahDari(v: FormDataEntryValue | null) {
  const t = String(v ?? "").replace(/[.\s]/g, "").replace(/^Rp/i, "");
  if (t === "") return null;
  return /^\d+$/.test(t) ? Number(t) : NaN;
}

function segarkan() {
  for (const p of ["/pagu", "/pagu-bidang", "/", "/pra-rka/baru"]) revalidatePath(p);
}

/** BAPPERIDA menetapkan/mengubah pagu satu SKPD. Kosong = hapus (hanya bila belum dibagi & belum dipakai). */
export async function simpanPaguSkpd(_: HasilPagu, f: FormData): Promise<HasilPagu> {
  const user = await requireUser(["verifikator_bapperida", "admin"]);
  const skpdId = Number(f.get("skpdId"));
  const nilai = rupiahDari(f.get("nilai"));
  const catatan = String(f.get("catatan") ?? "").trim().slice(0, 500) || null;
  const skpd = await prisma.skpd.findUnique({ where: { id: skpdId }, select: { nama: true } });
  if (!skpd) return { galat: "SKPD tidak ditemukan." };
  if (Number.isNaN(nilai) || (nilai != null && nilai > MAKS)) return { galat: "Isi pagu dengan angka rupiah, mis. 1.250.000.000." };
  const r = await ringkasPagu(TAHUN_PRA_RKA, skpdId);

  if (nilai == null) {
    if (r.paguSkpd == null) return { ok: "Pagu belum ditetapkan." };
    if (r.teralokasi > 0 || r.terpakai > 0) return { galat: `Pagu ${skpd.nama} sudah dibagi ke bidang atau dipakai PRA-RKA; ubah nilainya, jangan dikosongkan.` };
    await prisma.paguSkpd.delete({ where: { tahun_skpdId: { tahun: TAHUN_PRA_RKA, skpdId } } });
    await audit(user.id, "hapus_pagu_skpd", "pagu_skpd", `${TAHUN_PRA_RKA}:${skpdId}`, { sebelum: r.paguSkpd });
    segarkan();
    return { ok: "Pagu dihapus." };
  }
  await prisma.paguSkpd.upsert({
    where: { tahun_skpdId: { tahun: TAHUN_PRA_RKA, skpdId } },
    create: { tahun: TAHUN_PRA_RKA, skpdId, nilai: BigInt(nilai), catatan, diubahOlehId: user.id },
    update: { nilai: BigInt(nilai), catatan, diubahOlehId: user.id },
  });
  await audit(user.id, "set_pagu_skpd", "pagu_skpd", `${TAHUN_PRA_RKA}:${skpdId}`, { sebelum: r.paguSkpd, sesudah: nilai, catatan });
  segarkan();
  // pagu diturunkan di bawah pembagian/pemakaian: disimpan, Kepala SKPD perlu menyesuaikan
  const peringatan = nilai < r.teralokasi
    ? `Pagu baru lebih kecil dari total pembagian bidang (${rupiah(r.teralokasi)}); Kepala SKPD perlu menyesuaikan pembagian.`
    : nilai < r.terpakai ? `Pagu baru lebih kecil dari total PRA-RKA SKPD (${rupiah(r.terpakai)}); PRA-RKA tidak dapat diajukan sampai disesuaikan.` : undefined;
  return { ok: `Pagu ${skpd.nama} ${rupiah(nilai)} disimpan.`, peringatan };
}

/** Kepala SKPD membagi pagu SKPD-nya ke bidang (semua baris sekaligus). Total <= pagu SKPD. */
export async function simpanPaguBidang(_: HasilPagu, f: FormData): Promise<HasilPagu> {
  const user = await requireUser(["kepala_skpd"]);
  if (!user.skpdId) return { galat: "Akun Anda belum dikaitkan dengan SKPD." };
  const r = await ringkasPagu(TAHUN_PRA_RKA, user.skpdId);
  if (r.paguSkpd == null) return { galat: "Pagu SKPD belum ditetapkan BAPPERIDA; pembagian belum dapat diisi." };

  const isi = new Map<number, number | null>();
  for (const b of r.bidang) {
    if (!f.has(`nilai_${b.id}`)) continue;
    const v = rupiahDari(f.get(`nilai_${b.id}`));
    if (Number.isNaN(v) || (v != null && v > MAKS)) return { galat: `Pagu ${b.nama}: isi dengan angka rupiah.` };
    if (v == null && b.jumlahPraRka > 0) return { galat: `${b.nama} sudah punya PRA-RKA; isi pagunya (boleh 0), jangan dikosongkan.` };
    isi.set(b.id, v);
  }
  const total = r.bidang.reduce((s, b) => s + (isi.has(b.id) ? isi.get(b.id) ?? 0 : b.pagu ?? 0), 0);
  if (total > r.paguSkpd) {
    return { galat: `Total pembagian ${rupiah(total)} melebihi pagu SKPD ${rupiah(r.paguSkpd)} (lebih ${rupiah(total - r.paguSkpd)}).` };
  }
  const sebelum = Object.fromEntries(r.bidang.map((b) => [b.id, b.pagu]));
  await prisma.$transaction(async (tx) => {
    for (const [bidangId, v] of isi) {
      const kunci = { tahun_bidangId: { tahun: TAHUN_PRA_RKA, bidangId } };
      if (v == null) await tx.paguBidang.deleteMany({ where: { tahun: TAHUN_PRA_RKA, bidangId } });
      else await tx.paguBidang.upsert({ where: kunci, create: { tahun: TAHUN_PRA_RKA, bidangId, nilai: BigInt(v), diubahOlehId: user.id }, update: { nilai: BigInt(v), diubahOlehId: user.id } });
    }
  });
  await audit(user.id, "set_pagu_bidang", "pagu_bidang", `${TAHUN_PRA_RKA}:${user.skpdId}`, { sebelum, sesudah: Object.fromEntries(isi) });
  segarkan();
  const lebih = r.bidang.filter((b) => isi.has(b.id) && (isi.get(b.id) ?? 0) < b.terpakai);
  return {
    ok: `Pembagian disimpan: ${rupiah(total)} dari ${rupiah(r.paguSkpd)} (belum dibagi ${rupiah(r.paguSkpd - total)}).`,
    peringatan: lebih.length ? `Pagu lebih kecil dari total PRA-RKA-nya: ${lebih.map((b) => b.nama).join(", ")}. PRA-RKA bidang tersebut tidak dapat diajukan sampai disesuaikan.` : undefined,
  };
}
