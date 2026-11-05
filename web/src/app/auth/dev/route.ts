import { NextResponse, type NextRequest } from "next/server";
import type { Role } from "@/generated/prisma/enums";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { devLoginEnabled } from "@/lib/env";
import { AKSES, PERAN_LABEL } from "@/lib/peran";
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
  const role = String(form.get("role")) as Role;
  if (!(AKSES.semua as readonly string[]).includes(role)) {
    return NextResponse.json({ message: `Peran tidak dikenal: ${role}` }, { status: 422 });
  }
  let skpdId: number | null = null;
  if (role === "operator_skpd") {
    skpdId = Number(form.get("skpdId"));
    const skpd = await prisma.skpd.findUnique({ where: { id: skpdId } });
    if (!skpd) {
      return NextResponse.json(
        { message: "Pilih SKPD untuk operator. Bila daftar kosong, jalankan tools/sinkron_siaptuba.py --dummy." },
        { status: 422 },
      );
    }
  }
  const sid = role === "operator_skpd" ? `dev-operator-${skpdId}` : `dev-${role}`;
  const nama = `Pengguna Dev (${PERAN_LABEL[role]})`;
  const user = await prisma.user.upsert({
    where: { siaptubaId: sid },
    create: { siaptubaId: sid, nama, opdNama: "Mode pengembangan", role, skpdId },
    update: { lastLoginAt: new Date(), role, skpdId, nama },
  });
  await audit(user.id, "login", "user", user.id, { via: "dev", role });
  await createSession(user.id);
  return NextResponse.redirect(new URL("/", req.url), 303);
}
