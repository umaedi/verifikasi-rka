import { after, NextResponse, type NextRequest } from "next/server";
import { urlApp } from "@/lib/urlApp";
import { audit, lanjutAman } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { cocokSandi } from "@/lib/sandi";
import { tautkanSiaptuba } from "@/lib/siaptubaDb";
import { createSession } from "@/lib/session";

const MAKS_GAGAL = 5;
const KUNCI_MENIT = 15;

// Pembatas per alamat IP (per proses web; best-effort): menahan tebakan banyak NIP sekaligus.
const PER_IP = new Map<string, { n: number; sampai: number }>();
const IP_MAKS = 30, IP_JENDELA_MS = 15 * 60 * 1000;

function kembali(req: NextRequest, pesan: string, nip?: string, lanjut?: string | null) {
  const u = urlApp("/login", req);
  u.searchParams.set("error", pesan);
  if (nip) u.searchParams.set("nip", nip);
  if (lanjut) u.searchParams.set("lanjut", lanjut);
  return NextResponse.redirect(u, 303);
}

// Login akun lokal: NIP + kata sandi (akun dibuat admin di /admin/pengguna).
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "lokal";
  const now = Date.now();
  const jatah = PER_IP.get(ip);
  if (jatah && jatah.sampai > now && jatah.n >= IP_MAKS) {
    return kembali(req, "Terlalu banyak percobaan masuk dari perangkat ini. Coba lagi dalam 15 menit.");
  }

  const form = await req.formData();
  const nip = String(form.get("nip") ?? "").replace(/\D/g, "");
  const sandi = String(form.get("sandi") ?? "");
  const lanjut = lanjutAman(form.get("lanjut"));
  if (!nip || !sandi) return kembali(req, "Isi NIP dan kata sandi.", nip, lanjut);

  const user = await prisma.user.findUnique({ where: { nip } });
  if (user?.terkunciSampai && user.terkunciSampai.getTime() > now) {
    const jam = user.terkunciSampai.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
    return kembali(req, `Akun dikunci sementara karena terlalu banyak percobaan gagal. Coba lagi setelah pukul ${jam} WIB.`, nip, lanjut);
  }
  // selalu menghitung hash (juga bila NIP tidak ada) agar waktu respons tidak membocorkan NIP terdaftar
  const cocok = await cocokSandi(sandi, user?.passwordHash);
  if (!user || !cocok || !user.aktif) {
    PER_IP.set(ip, jatah && jatah.sampai > now ? { n: jatah.n + 1, sampai: jatah.sampai } : { n: 1, sampai: now + IP_JENDELA_MS });
    if (user && !cocok) {
      const gagal = user.gagalMasuk + 1;
      const kunci = gagal >= MAKS_GAGAL;
      await prisma.user.update({
        where: { id: user.id },
        data: kunci ? { gagalMasuk: 0, terkunciSampai: new Date(now + KUNCI_MENIT * 60 * 1000) } : { gagalMasuk: gagal },
      });
      await audit(user.id, kunci ? "login_dikunci" : "login_gagal", "user", user.id, { ip });
    }
    // akun nonaktif dengan sandi benar mendapat pesan yang sama: tidak mengungkap status akun
    return kembali(req, "NIP atau kata sandi salah.", nip, lanjut);
  }

  await prisma.user.update({ where: { id: user.id }, data: { gagalMasuk: 0, terkunciSampai: null, lastLoginAt: new Date() } });
  await audit(user.id, "login", "user", user.id, { via: "sandi", ip });
  await createSession(user.id);
  // tautkan ke akun SIAPTUBA (penerima notifikasi) bila belum; setelah respons agar login tidak tertahan
  if (!user.siaptubaId && user.nip) {
    const nipUser = user.nip;
    after(async () => {
      try { await tautkanSiaptuba(user.id, nipUser); } catch (e) { console.warn("[siaptuba] gagal menautkan akun:", (e as Error).message); }
    });
  }
  return NextResponse.redirect(urlApp(user.wajibGantiSandi ? "/akun/sandi" : lanjut ?? "/", req), 303);
}
