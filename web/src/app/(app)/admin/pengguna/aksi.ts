"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { audit, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { LINGKUP_PERAN, PERAN_KEPALA_SKPD, PERAN_LABEL } from "@/lib/peran";
import { hashSandi, sandiAcak } from "@/lib/sandi";
import { cariPegawaiSiaptuba, tautkanSiaptuba } from "@/lib/siaptubaDb";

export type HasilPengguna = { galat?: string; ok?: string; sandi?: string; id?: string } | null;

// Admin mengelola semua akun (/admin/pengguna). Kepala SKPD mengelola akun Operator SKPD & Kepala Bidang
// di SKPD-nya sendiri (/pengguna-skpd, D54): SKPD dikunci dari sesi, peran lain & akunnya sendiri tidak.

type Pengelola = Awaited<ReturnType<typeof requireUser>>;

/** Pengelola boleh mengubah akun ini? Akun di luar wewenang dijawab "tidak ditemukan" agar tidak terungkap. */
function berwenang(me: Pengelola, target: { id: string; role: Role; skpdId: number | null }) {
  if (me.role === "admin") return true;
  return target.id !== me.id && target.skpdId === me.skpdId && PERAN_KEPALA_SKPD.includes(target.role);
}

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Petakan nama unit SIAPTUBA ke SKPD aktif (nama sama setelah dinormalkan); null bila tidak terpetakan. */
async function petaSkpd(skpdNama: string | null) {
  if (!skpdNama) return null;
  const aktif = await prisma.skpd.findMany({ where: { status: "aktif" }, select: { id: true, nama: true } });
  return aktif.find((s) => norm(s.nama) === norm(skpdNama)) ?? null;
}

/**
 * Kepala SKPD hanya menambahkan pegawai SKPD-nya (D54). Ditolak hanya bila unit SIAPTUBA jelas cocok dengan
 * SKPD LAIN; nama unit yang tidak terpetakan (penulisan berbeda dengan SIPD), NIP tak ditemukan, atau SIAPTUBA
 * tak terhubung tetap diizinkan dengan peringatan.
 */
async function cekPegawaiSkpd(nip: string, skpdId: number): Promise<{ tolak?: string; peringatan?: string }> {
  try {
    const p = await cariPegawaiSiaptuba(nip);
    if (!p) return { peringatan: " Peringatan: NIP tidak ditemukan di SIAPTUBA; pastikan NIP benar." };
    const s = await petaSkpd(p.skpdNama);
    if (s && s.id !== skpdId) return { tolak: `Menurut SIAPTUBA, NIP ${nip} adalah pegawai ${s.nama}. Kepala SKPD hanya dapat menambahkan pegawai SKPD-nya; hubungi admin bila data SIAPTUBA belum diperbarui.` };
    if (!s && p.skpdNama) return { peringatan: ` Catatan: unit kerja di SIAPTUBA tercatat "${p.skpdNama}".` };
    return {};
  } catch {
    return { peringatan: " (SIAPTUBA tidak dapat dihubungi; unit kerja pegawai tidak diperiksa.)" };
  }
}

function segarkan() {
  revalidatePath("/admin/pengguna");
  revalidatePath("/pengguna-skpd");
  revalidatePath("/bidang");
}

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
  const me = await requireUser(["admin", "kepala_skpd"]);
  const kadis = me.role === "kepala_skpd";
  const id = teks(f, "id") || null;
  const nip = teks(f, "nip").replace(/\s/g, "");
  const nama = teks(f, "nama");
  const jabatan = teks(f, "jabatan") || null;
  const role = teks(f, "role") as Role;
  const aktif = id ? f.get("aktif") === "on" : true;
  if (!NIP_RE.test(nip)) return { galat: "NIP harus berupa 8–24 digit angka." };
  if (nama.length < 3) return { galat: "Nama minimal 3 karakter." };
  if (!(role in PERAN_LABEL) || role === "none") return { galat: "Pilih peran." };
  if (kadis && !me.skpdId) return { galat: "Akun Anda belum dikaitkan dengan SKPD. Hubungi admin aplikasi." };
  if (kadis && !PERAN_KEPALA_SKPD.includes(role)) return { galat: "Kepala SKPD hanya dapat mengelola akun Operator SKPD dan Kepala Bidang." };
  const lama = id ? await prisma.user.findUnique({ where: { id } }) : null;
  if (id && (!lama || !berwenang(me, lama))) return { galat: "Pengguna tidak ditemukan." };
  // Kepala SKPD: SKPD selalu SKPD akunnya (isian form diabaikan)
  const l = await lingkup(role, kadis ? me.skpdId : angka(f, "skpdId"), angka(f, "bidangId"), lama?.skpdId ?? null);
  if (typeof l === "string") return { galat: l };
  if (id === me.id && (role !== "admin" || !aktif)) return { galat: "Admin tidak dapat menurunkan peran atau menonaktifkan akunnya sendiri." };
  let peringatan = "";
  if (kadis && (!lama || lama.nip !== nip)) {
    const c = await cekPegawaiSkpd(nip, me.skpdId!);
    if (c.tolak) return { galat: c.tolak };
    peringatan = c.peringatan ?? "";
  }

  try {
    if (id && lama) {
      await prisma.user.update({
        where: { id },
        // dinonaktifkan: sesi yang sedang berjalan langsung gugur
        data: { nip, nama, jabatan, role, ...l, aktif, ...(lama.aktif && !aktif ? { sandiDiubahAt: new Date() } : {}) },
      });
      await audit(me.id, "ubah_pengguna", "user", id, { nip, role, ...l, aktif, oleh: me.role });
      const taut = await tautAman(id, nip);
      segarkan();
      return { ok: `Perubahan disimpan.${taut}${peringatan}`, id };
    }
    const sandi = sandiAcak();
    const baru = await prisma.user.create({
      data: { nip, nama, jabatan, role, ...l, passwordHash: await hashSandi(sandi), wajibGantiSandi: true, sandiDiubahAt: new Date() },
    });
    await audit(me.id, "buat_pengguna", "user", baru.id, { nip, role, ...l, oleh: me.role });
    const taut = await tautAman(baru.id, nip);
    segarkan();
    return { ok: `Akun ${nama} dibuat.${taut}${peringatan}`, sandi, id: baru.id };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      // Kepala SKPD tidak diberi tahu siapa pemilik NIP itu
      return { galat: kadis ? `NIP ${nip} sudah terdaftar pada akun lain. Hubungi admin aplikasi.` : `NIP ${nip} sudah dipakai akun lain.` };
    }
    throw e;
  }
}

/** Buat kata sandi sementara baru (juga membuka kunci); semua sesi pengguna itu gugur. */
export async function resetSandi(_: HasilPengguna, f: FormData): Promise<HasilPengguna> {
  const me = await requireUser(["admin", "kepala_skpd"]);
  const id = teks(f, "id");
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u || !berwenang(me, u)) return { galat: "Pengguna tidak ditemukan." };
  if (!u.nip) return { galat: "Isi NIP pengguna ini lalu simpan sebelum membuat kata sandi." };
  const sandi = sandiAcak();
  await prisma.user.update({
    where: { id },
    data: { passwordHash: await hashSandi(sandi), wajibGantiSandi: true, sandiDiubahAt: new Date(), gagalMasuk: 0, terkunciSampai: null },
  });
  await audit(me.id, "reset_sandi", "user", id, { oleh: me.role });
  segarkan();
  return { ok: `Kata sandi sementara untuk ${u.nama} dibuat; sesi lamanya diakhiri.`, sandi, id };
}

/** Isi otomatis nama & jabatan dari data pegawai SIAPTUBA (kueri langsung, tabel profiles) berdasarkan NIP. */
export async function cariPegawai(nip: string) {
  await requireUser(["admin", "kepala_skpd"]);
  try {
    const p = await cariPegawaiSiaptuba(nip);
    if (!p) return { ada: false as const };
    // SKPD dipilih otomatis hanya bila nama SKPD SIAPTUBA sama dengan nama SKPD aktif (SIPD)
    const skpd = await petaSkpd(p.skpdNama);
    return { ada: true as const, namaLengkap: p.namaLengkap, jabatan: p.jabatan, skpdNama: p.skpdNama, skpdId: skpd?.id ?? null, punyaAkunSiaptuba: !!p.userId };
  } catch (e) {
    console.warn("[siaptuba] pencarian pegawai gagal:", (e as Error).message);
    return { galat: "Database SIAPTUBA tidak dapat dihubungi; isi nama dan jabatan manual." };
  }
}
