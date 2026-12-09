"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { audit, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { LINGKUP_PERAN, PERAN_LABEL } from "@/lib/peran";
import { hashSandi, sandiAcak } from "@/lib/sandi";
import { cariPegawaiSiaptuba, tautkanSiaptuba } from "@/lib/siaptubaDb";

export type HasilPengguna = { galat?: string; ok?: string; sandi?: string; id?: string } | null;

const NIP_RE = /^\d{8,24}$/;
const teks = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const angka = (f: FormData, k: string) => (f.get(k) ? Number(f.get(k)) : null);

/** Validasi peran & lingkup organisasi; mengembalikan pesan galat atau data lingkup yang dinormalkan. */
async function lingkup(role: Role, skpdId: number | null, bidangId: number | null, skpdLama: number | null = null) {
  const butuh = LINGKUP_PERAN[role];
  if (butuh === "tidak") return { skpdId: null, bidangId: null };
  if (!skpdId) return `${PERAN_LABEL[role]} wajib dikaitkan dengan SKPD.`;
  const skpd = await prisma.skpd.findUnique({ where: { id: skpdId } });
  if (!skpd) return "SKPD tidak ditemukan.";
  if (skpd.status !== "aktif" && skpdId !== skpdLama) return `${skpd.nama} nonaktif (tidak ada di daftar SKPD SIPD); pilih SKPD aktif.`;
  if (butuh === "skpd") return { skpdId, bidangId: null };
  if (!bidangId) return `${PERAN_LABEL[role]} wajib dikaitkan dengan bidang. Tambahkan bidang di menu SKPD & Bidang bila belum ada.`;
  const bidang = await prisma.bidang.findUnique({ where: { id: bidangId } });
  if (!bidang || bidang.skpdId !== skpdId) return "Bidang tidak termasuk SKPD yang dipilih.";
  if (!bidang.aktif) return `Bidang ${bidang.nama} nonaktif.`;
  return { skpdId, bidangId };
}

/** Tautkan ke akun SIAPTUBA lewat NIP; kegagalan tidak membatalkan penyimpanan. Mengembalikan keterangan singkat. */
async function tautAman(userId: string, nip: string) {
  try {
    const r = await tautkanSiaptuba(userId, nip);
    return r.tertaut ? " Tertaut ke akun SIAPTUBA (menerima notifikasi)." : r.pegawai ? " NIP ada di SIAPTUBA tetapi belum punya akun SIAPTUBA." : " NIP tidak ditemukan di SIAPTUBA.";
  } catch {
    return " (SIAPTUBA tidak dapat dihubungi; tautan notifikasi dicoba lagi saat pengguna masuk.)";
  }
}

export async function simpanPengguna(_: HasilPengguna, f: FormData): Promise<HasilPengguna> {
  const admin = await requireUser(["admin"]);
  const id = teks(f, "id") || null;
  const nip = teks(f, "nip").replace(/\s/g, "");
  const nama = teks(f, "nama");
  const jabatan = teks(f, "jabatan") || null;
  const role = teks(f, "role") as Role;
  const aktif = id ? f.get("aktif") === "on" : true;
  if (!NIP_RE.test(nip)) return { galat: "NIP harus berupa 8–24 digit angka." };
  if (nama.length < 3) return { galat: "Nama minimal 3 karakter." };
  if (!(role in PERAN_LABEL) || role === "none") return { galat: "Pilih peran." };
  const lamaSkpd = id ? (await prisma.user.findUnique({ where: { id }, select: { skpdId: true } }))?.skpdId ?? null : null;
  const l = await lingkup(role, angka(f, "skpdId"), angka(f, "bidangId"), lamaSkpd);
  if (typeof l === "string") return { galat: l };
  if (id === admin.id && (role !== "admin" || !aktif)) return { galat: "Admin tidak dapat menurunkan peran atau menonaktifkan akunnya sendiri." };

  try {
    if (id) {
      const lama = await prisma.user.findUnique({ where: { id } });
      if (!lama) return { galat: "Pengguna tidak ditemukan." };
      await prisma.user.update({
        where: { id },
        // dinonaktifkan: sesi yang sedang berjalan langsung gugur
        data: { nip, nama, jabatan, role, ...l, aktif, ...(lama.aktif && !aktif ? { sandiDiubahAt: new Date() } : {}) },
      });
      await audit(admin.id, "ubah_pengguna", "user", id, { nip, role, ...l, aktif });
      const taut = await tautAman(id, nip);
      revalidatePath("/admin/pengguna");
      return { ok: `Perubahan disimpan.${taut}`, id };
    }
    const sandi = sandiAcak();
    const baru = await prisma.user.create({
      data: { nip, nama, jabatan, role, ...l, passwordHash: await hashSandi(sandi), wajibGantiSandi: true, sandiDiubahAt: new Date() },
    });
    await audit(admin.id, "buat_pengguna", "user", baru.id, { nip, role, ...l });
    const taut = await tautAman(baru.id, nip);
    revalidatePath("/admin/pengguna");
    return { ok: `Akun ${nama} dibuat.${taut}`, sandi, id: baru.id };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { galat: `NIP ${nip} sudah dipakai akun lain.` };
    throw e;
  }
}

/** Buat kata sandi sementara baru (juga membuka kunci); semua sesi pengguna itu gugur. */
export async function resetSandi(_: HasilPengguna, f: FormData): Promise<HasilPengguna> {
  const admin = await requireUser(["admin"]);
  const id = teks(f, "id");
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) return { galat: "Pengguna tidak ditemukan." };
  if (!u.nip) return { galat: "Isi NIP pengguna ini lalu simpan sebelum membuat kata sandi." };
  const sandi = sandiAcak();
  await prisma.user.update({
    where: { id },
    data: { passwordHash: await hashSandi(sandi), wajibGantiSandi: true, sandiDiubahAt: new Date(), gagalMasuk: 0, terkunciSampai: null },
  });
  await audit(admin.id, "reset_sandi", "user", id);
  revalidatePath("/admin/pengguna");
  return { ok: `Kata sandi sementara untuk ${u.nama} dibuat; sesi lamanya diakhiri.`, sandi, id };
}

/** Isi otomatis nama & jabatan dari data pegawai SIAPTUBA (kueri langsung, tabel profiles) berdasarkan NIP. */
export async function cariPegawai(nip: string) {
  await requireUser(["admin"]);
  try {
    const p = await cariPegawaiSiaptuba(nip);
    if (!p) return { ada: false as const };
    // SKPD dipilih otomatis hanya bila nama SKPD SIAPTUBA sama dengan nama SKPD aktif (SIPD)
    const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const aktif = p.skpdNama ? await prisma.skpd.findMany({ where: { status: "aktif" }, select: { id: true, nama: true } }) : [];
    const skpd = aktif.find((s) => norm(s.nama) === norm(p.skpdNama!));
    return { ada: true as const, namaLengkap: p.namaLengkap, jabatan: p.jabatan, skpdNama: p.skpdNama, skpdId: skpd?.id ?? null, punyaAkunSiaptuba: !!p.userId };
  } catch (e) {
    console.warn("[siaptuba] pencarian pegawai gagal:", (e as Error).message);
    return { galat: "Database SIAPTUBA tidak dapat dihubungi; isi nama dan jabatan manual." };
  }
}
