import { NextResponse, type NextRequest } from "next/server";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { devLoginEnabled } from "@/lib/env";
import { createSession } from "@/lib/session";

// Login pengembangan tanpa SSO: hanya aktif bila AUTH_DEV_LOGIN=true dan bukan production.
export async function POST(req: NextRequest) {
  if (!devLoginEnabled()) {
    return NextResponse.json(
      { message: "Login dev nonaktif. Set AUTH_DEV_LOGIN=true di .env (hanya untuk pengembangan)." },
      { status: 403 },
    );
  }
  const form = await req.formData();
  const role = form.get("role") === "verifikator" ? "verifikator" : "admin";
  const sid = `dev-${role}`;
  const user = await prisma.user.upsert({
    where: { siaptubaId: sid },
    create: { siaptubaId: sid, nama: `Pengguna Dev (${role})`, opdNama: "Mode pengembangan", role },
    update: { lastLoginAt: new Date(), role },
  });
  await audit(user.id, "login", "user", user.id, { via: "dev" });
  await createSession(user.id);
  return NextResponse.redirect(new URL("/", req.url), 303);
}
