import { NextResponse, type NextRequest } from "next/server";
import { urlApp } from "@/lib/urlApp";
import type { Role } from "@/generated/prisma/enums";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { devLoginEnabled } from "@/lib/env";
import { AKSES, LINGKUP_PERAN, PERAN_LABEL } from "@/lib/peran";
import { createSession } from "@/lib/session";

// Login pengembangan tanpa kata sandi: hanya aktif bila AUTH_DEV_LOGIN=true (lihat lib/env.ts).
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
  const lingkup = LINGKUP_PERAN[role];
  let skpdId: number | null = null;
  let bidangId: number | null = null;
  if (lingkup !== "tidak") {
    skpdId = Number(form.get("skpdId"));
    const skpd = await prisma.skpd.findUnique({ where: { id: skpdId } });
    if (!skpd) {
      return NextResponse.json({ message: "Pilih SKPD untuk peran ini." }, { status: 422 });
    }
  }
  if (lingkup === "bidang") {
    // tanpa bidangId (mis. skrip uji): bidang aktif pertama SKPD tersebut
    const diminta = form.get("bidangId") ? Number(form.get("bidangId")) : null;
    const bidang = await prisma.bidang.findFirst({
      where: { skpdId: skpdId!, aktif: true, ...(diminta ? { id: diminta } : {}) },
      orderBy: [{ urutan: "asc" }, { nama: "asc" }],
    });
    if (!bidang) {
      return NextResponse.json({ message: "SKPD ini belum punya bidang aktif. Tambahkan di Admin > SKPD & Bidang." }, { status: 422 });
    }
    bidangId = bidang.id;
  }
  // satu akun dev per peran & SKPD; bidang diperbarui tiap login (PRA-RKA lama tanpa bidang tetap terlihat oleh pembuatnya)
  const sid = lingkup === "tidak" ? `dev-${role}` : role === "operator_skpd" ? `dev-operator-${skpdId}` : `dev-${role}-${skpdId}`;
  const nama = `Pengguna Dev (${PERAN_LABEL[role]})`;
  const user = await prisma.user.upsert({
    where: { siaptubaId: sid },
    create: { siaptubaId: sid, nama, opdNama: "Mode pengembangan", role, skpdId, bidangId },
    update: { lastLoginAt: new Date(), role, skpdId, bidangId, nama, aktif: true },
  });
  await audit(user.id, "login", "user", user.id, { via: "dev", role, skpdId, bidangId });
  await createSession(user.id);
  return NextResponse.redirect(urlApp("/", req), 303);
}
