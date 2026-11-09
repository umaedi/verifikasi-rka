import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { bisaLihat } from "@/lib/praRka";

export async function GET(_req: Request, ctx: RouteContext<"/api/pra-rka/[id]/tanda-tangan/[ttdId]">) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  const { id, ttdId } = await ctx.params;
  const t = await prisma.praRkaTandaTangan.findFirst({
    where: { id: ttdId, praRkaId: id },
    select: { gambar: true, gambarSha256: true, praRka: { select: { skpdId: true, status: true } } },
  });
  if (!t || !bisaLihat(auth.user, t.praRka)) return NextResponse.json({ message: "Tidak ditemukan." }, { status: 404 });
  return new NextResponse(Buffer.from(t.gambar), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=86400, immutable",
      ETag: `"${t.gambarSha256}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
