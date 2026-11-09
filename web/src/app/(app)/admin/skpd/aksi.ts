"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export type HasilSkpd = { galat?: string; ok?: string } | null;

// kode SKPD format SIPD, mis. 2.16.2.20.2.21.17.0000
const KODE_SKPD = /^\d\.\d{2}\.\d\.\d{2}\.\d\.\d{2}\.\d{2}\.\d{4}$/;
const teks = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function simpanSkpd(_: HasilSkpd, f: FormData): Promise<HasilSkpd> {
  const admin = await requireUser(["admin"]);
  const id = f.get("id") ? Number(f.get("id")) : null;
  const nama = teks(f, "nama");
  const kode = teks(f, "kode");
  const singkatan = teks(f, "singkatan") || null;
  const status = teks(f, "status") === "nonaktif" ? "nonaktif" : "aktif";
  if (nama.length < 3) return { galat: "Nama SKPD minimal 3 karakter." };
  if (!KODE_SKPD.test(kode)) return { galat: "Kode SKPD harus berformat SIPD, mis. 2.16.2.20.2.21.17.0000." };
  const lama = id ? await prisma.skpd.findUnique({ where: { id } }) : null;
  if (id && !lama) return { galat: "SKPD tidak ditemukan." };
  // tanda dummy hilang hanya bila admin mengganti kodenya (pra-cek memakai kode ini untuk VR organisasi)
  const data = { nama, kode, singkatan, status, kodeDummy: !!lama?.kodeDummy && lama.kode === kode };
  if (id) {
    await prisma.skpd.update({ where: { id }, data });
    await audit(admin.id, "ubah_skpd", "skpd", String(id), data);
    revalidatePath("/admin/skpd");
    return { ok: "SKPD disimpan." };
  }
  const baru = await prisma.skpd.create({ data });
  await audit(admin.id, "buat_skpd", "skpd", String(baru.id), data);
  redirect(`/admin/skpd?id=${baru.id}`);
}
