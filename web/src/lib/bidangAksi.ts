"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { audit, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Kelola bidang: admin untuk SKPD mana pun (/admin/skpd), Kepala SKPD untuk SKPD-nya sendiri (/bidang).
export type HasilBidang = { galat?: string; ok?: string } | null;

const teks = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** SKPD yang boleh dikelola: Kepala SKPD selalu SKPD akunnya (isian form diabaikan). */
async function skpdBerwenang(f: FormData) {
  const user = await requireUser(["admin", "kepala_skpd"]);
  const skpdId = user.role === "admin" ? Number(f.get("skpdId")) : user.skpdId;
  return { user, skpdId: skpdId || null };
}

function segarkan() {
  revalidatePath("/admin/skpd");
  revalidatePath("/bidang");
}

export async function tambahBidang(_: HasilBidang, f: FormData): Promise<HasilBidang> {
  const { user, skpdId } = await skpdBerwenang(f);
  if (!skpdId) return { galat: "Akun Anda belum dikaitkan dengan SKPD. Hubungi admin." };
  const nama = teks(f, "nama").replace(/\s+/g, " ");
  if (nama.length < 3) return { galat: "Nama bidang minimal 3 karakter." };
  if (nama.length > 120) return { galat: "Nama bidang maksimal 120 karakter." };
  try {
    const urutan = await prisma.bidang.count({ where: { skpdId } });
    const b = await prisma.bidang.create({ data: { skpdId, nama, urutan } });
    await audit(user.id, "buat_bidang", "bidang", String(b.id), { skpdId, nama });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { galat: `Bidang "${nama}" sudah ada.` };
    throw e;
  }
  segarkan();
  return { ok: `"${nama}" ditambahkan.` };
}

export async function ubahBidang(_: HasilBidang, f: FormData): Promise<HasilBidang> {
  const user = await requireUser(["admin", "kepala_skpd"]);
  const id = Number(f.get("id"));
  const aksi = teks(f, "aksi");
  const b = await prisma.bidang.findUnique({ where: { id }, include: { _count: { select: { users: true, praRka: true } } } });
  // bidang SKPD lain diperlakukan sebagai tidak ada bagi Kepala SKPD
  if (!b || (user.role === "kepala_skpd" && b.skpdId !== user.skpdId)) return { galat: "Bidang tidak ditemukan." };
  try {
    if (aksi === "hapus") {
      if (b._count.users || b._count.praRka) {
        return { galat: `"${b.nama}" masih dipakai ${b._count.users} akun dan ${b._count.praRka} PRA-RKA; nonaktifkan saja.` };
      }
      await prisma.bidang.delete({ where: { id } });
    } else if (aksi === "aktif" || aksi === "nonaktif") {
      await prisma.bidang.update({ where: { id }, data: { aktif: aksi === "aktif" } });
    } else {
      const nama = teks(f, "nama").replace(/\s+/g, " ");
      if (nama.length < 3) return { galat: "Nama bidang minimal 3 karakter." };
      if (nama.length > 120) return { galat: "Nama bidang maksimal 120 karakter." };
      await prisma.bidang.update({ where: { id }, data: { nama } });
    }
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { galat: "Nama bidang sudah dipakai bidang lain di SKPD ini." };
    throw e;
  }
  await audit(user.id, `bidang_${aksi || "ubah"}`, "bidang", String(id), { nama: b.nama, skpdId: b.skpdId });
  segarkan();
  return { ok: aksi === "hapus" ? `"${b.nama}" dihapus.` : "Bidang diperbarui." };
}
