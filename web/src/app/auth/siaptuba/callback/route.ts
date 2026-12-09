import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createSession } from "@/lib/session";
import { adminIds, ssoConfig, type SiaptubaUser } from "@/lib/siaptuba";

function gagal(appUrl: string, pesan: string) {
  const url = new URL("/login", appUrl);
  url.searchParams.set("error", pesan);
  return NextResponse.redirect(url);
}

export async function GET(req: NextRequest) {
  const cfg = ssoConfig();
  const jar = await cookies();
  const state = jar.get("vrka_oauth_state")?.value;
  jar.delete("vrka_oauth_state");

  const p = req.nextUrl.searchParams;
  if (p.get("error")) return gagal(cfg.appUrl, `SIAPTUBA menolak login: ${p.get("error_description") ?? p.get("error")}`);
  if (!state || p.get("state") !== state) return gagal(cfg.appUrl, "Sesi login kedaluwarsa atau tidak valid. Silakan coba lagi.");
  const code = p.get("code");
  if (!code) return gagal(cfg.appUrl, "SIAPTUBA tidak mengirim kode otorisasi.");

  const tokenRes = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      code,
    }),
  });
  if (!tokenRes.ok) {
    console.error("SSO token gagal", tokenRes.status, await tokenRes.text());
    return gagal(cfg.appUrl, `Penukaran token SSO gagal (HTTP ${tokenRes.status}). Periksa SIAPTUBA_CLIENT_ID/SECRET dan redirect URI ${cfg.redirectUri} di SIAPTUBA.`);
  }
  const { access_token } = (await tokenRes.json()) as { access_token?: string };
  if (!access_token) return gagal(cfg.appUrl, "Respons token SSO tidak memuat access_token.");

  const userRes = await fetch(cfg.userUrl, {
    headers: { Authorization: `Bearer ${access_token}`, Accept: "application/json" },
  });
  if (!userRes.ok) return gagal(cfg.appUrl, `Profil pengguna SIAPTUBA tidak dapat diambil (HTTP ${userRes.status}).`);
  const body = (await userRes.json()) as { data?: SiaptubaUser };
  const su = body.data;
  if (!su?.id) return gagal(cfg.appUrl, "Respons /api/sso/user SIAPTUBA tidak memuat data.id.");

  const sid = String(su.id);
  const jadiAdmin = adminIds().includes(sid);
  // opd_id SIAPTUBA = opds.id = bpkad_skpds.opd_id_source (tabel skpd hasil sinkronisasi)
  const skpd = su.opd_id == null ? null
    : await prisma.skpd.findUnique({ where: { opdIdSource: Number(su.opd_id) }, select: { id: true } });
  const data = {
    nama: su.nama,
    email: su.email,
    photo: su.photo,
    opdId: su.opd_id == null ? null : String(su.opd_id),
    opdNama: su.opd_nama,
    skpdId: skpd?.id ?? null,
    lastLoginAt: new Date(),
  };
  const user = await prisma.user.upsert({
    where: { siaptubaId: sid },
    create: { siaptubaId: sid, ...data, role: jadiAdmin ? "admin" : "none" },
    update: { ...data, ...(jadiAdmin ? { role: "admin" as const } : {}) },
  });
  await audit(user.id, "login", "user", user.id, { via: "sso" });
  await createSession(user.id);
  return NextResponse.redirect(new URL("/", cfg.appUrl));
}
