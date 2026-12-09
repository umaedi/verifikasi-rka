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
  for (const p of ["/pagu", "/pagu-skpd", "/", "/pra-rka/baru"]) revalidatePath(p);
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
    if (r.jumlah > 0) return { galat: `${skpd.nama} sudah menyusun PRA-RKA; ubah nilai pagu, jangan dikosongkan.` };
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
  // pagu diturunkan di bawah yang sudah diteruskan: tetap disimpan, persetujuan Kepala SKPD berikutnya tertahan
  const peringatan = nilai < r.diteruskan
    ? `Pagu baru lebih kecil dari PRA-RKA yang sudah diteruskan (${rupiah(r.diteruskan)}); Kepala SKPD tidak dapat meneruskan PRA-RKA lagi sampai disesuaikan.`
    : undefined;
  return { ok: `Pagu ${skpd.nama} ${rupiah(nilai)} disimpan.`, peringatan };
}
