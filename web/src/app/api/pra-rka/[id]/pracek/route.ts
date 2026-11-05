import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { bisaEdit, bisaLihat, bisaPeriksa } from "@/lib/praRka";

// Status pra-cek (polling).
export async function GET(_req: Request, ctx: RouteContext<"/api/pra-rka/[id]/pracek">) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const pra = await prisma.praRka.findUnique({ where: { id }, select: { skpdId: true, status: true, pracekStatus: true, pracek: true, pracekAt: true } });
  if (!pra || !bisaLihat(auth.user, pra)) return NextResponse.json({ message: "PRA-RKA tidak ditemukan." }, { status: 404 });
  return NextResponse.json({ pracekStatus: pra.pracekStatus, pracek: pra.pracek, pracekAt: pra.pracekAt });
}

// Masukkan ke antrean pra-cek worker (rule VR-01..VR-21 atas data terstruktur).
export async function POST(_req: Request, ctx: RouteContext<"/api/pra-rka/[id]/pracek">) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  const pra = await prisma.praRka.findUnique({ where: { id }, select: { skpdId: true, status: true, pracekStatus: true } });
  if (!pra || !(bisaEdit(auth.user, pra) || bisaPeriksa(auth.user, pra))) {
    return NextResponse.json({ message: "Anda tidak dapat menjalankan pra-cek untuk PRA-RKA ini." }, { status: 403 });
  }
  if (pra.pracekStatus === "ANTRE" || pra.pracekStatus === "PROSES") return NextResponse.json({ ok: true });
  await prisma.praRka.update({ where: { id }, data: { pracekStatus: "ANTRE" } });
  return NextResponse.json({ ok: true });
}
