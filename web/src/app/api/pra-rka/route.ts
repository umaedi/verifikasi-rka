import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { apiUser, bacaJson } from "@/lib/api";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { bidangSkpd, hierarkiSubKegiatan, subKegiatanMaster, TAHUN_PRA_RKA } from "@/lib/praRka";

const Baru = z.object({ subKegiatanKode: z.string().regex(/^\d\.\d{2}\.\d{2}\.\d\.\d{2}\.\d{4}$/, "Format kode sub kegiatan tidak valid.") });

// Operator SKPD atau Kepala Bidang (D55) membuat PRA-RKA (draft) untuk satu sub kegiatan bidangnya.
export async function POST(req: NextRequest) {
  const auth = await apiUser(["operator_skpd", "kepala_bidang"]);
  if (auth.error) return auth.error;
  const skpd = auth.user.skpdId ? await prisma.skpd.findUnique({ where: { id: auth.user.skpdId } }) : null;
  if (!skpd) return NextResponse.json({ message: "Akun Anda belum dikaitkan dengan SKPD. Hubungi admin." }, { status: 422 });
  const bidang = auth.user.bidangId ? await prisma.bidang.findUnique({ where: { id: auth.user.bidangId } }) : null;
  if (!bidang || bidang.skpdId !== skpd.id || !bidang.aktif) {
    return NextResponse.json({ message: "Akun Anda belum dikaitkan dengan bidang aktif di SKPD-nya. Hubungi admin." }, { status: 422 });
  }
  // pagu (D45/D48): bidang menyusun setelah BAPPERIDA menetapkan pagu SKPD; tanpa pembagian per bidang
  const paguSkpd = await prisma.paguSkpd.findUnique({ where: { tahun_skpdId: { tahun: TAHUN_PRA_RKA, skpdId: skpd.id } } });
  if (!paguSkpd) return NextResponse.json({ message: `Pagu ${skpd.nama} tahun ${TAHUN_PRA_RKA} belum ditetapkan BAPPERIDA.` }, { status: 422 });
  const body = await bacaJson(req);
  if (body.error) return body.error;
  const p = Baru.safeParse(body.data);
  if (!p.success) return NextResponse.json({ message: p.error.issues[0].message }, { status: 422 });
  const kode = p.data.subKegiatanKode;

  const boleh = bidangSkpd(skpd.kode).some((b) => kode.startsWith(`${b}.`));
  if (!boleh) {
    return NextResponse.json({ message: `Sub kegiatan ${kode} di luar bidang urusan ${skpd.nama}.` }, { status: 422 });
  }
  const sk = await subKegiatanMaster(kode);
  if (!sk || sk.status !== "aktif") {
    return NextResponse.json({ message: `Sub kegiatan ${kode} tidak aktif di master Kepmendagri.` }, { status: 422 });
  }
  const hierarki = await hierarkiSubKegiatan(kode);
  try {
    const pra = await prisma.praRka.create({
      data: {
        tahun: TAHUN_PRA_RKA, skpdId: skpd.id, bidangId: bidang.id, subKegiatanKode: kode, hierarki,
        waktuMulai: 1, waktuSelesai: 12,
        keluaranTolokUkur: sk.indikator, keluaranSatuan: sk.satuan,
        dibuatOlehId: auth.user.id,
        riwayat: { create: { aksi: "buat", ke: "DRAFT", versi: 0, actorId: auth.user.id } },
      },
    });
    await audit(auth.user.id, "create", "pra_rka", pra.id, { subKegiatanKode: kode, bidangId: bidang.id });
    return NextResponse.json({ id: pra.id }, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const ada = await prisma.praRka.findFirst({
        where: { tahun: TAHUN_PRA_RKA, skpdId: skpd.id, subKegiatanKode: kode },
        select: { id: true, bidangId: true, dibuatOlehId: true, bidang: { select: { nama: true } } },
      });
      // satu sub kegiatan per SKPD; id hanya diberikan bila PRA-RKA itu milik bidang yang sama
      const milik = ada && (ada.bidangId === bidang.id || (ada.bidangId == null && ada.dibuatOlehId === auth.user.id));
      const oleh = ada?.bidang?.nama && !milik ? ` (disusun ${ada.bidang.nama})` : "";
      return NextResponse.json({ message: `PRA-RKA ${TAHUN_PRA_RKA} untuk sub kegiatan ini sudah ada${oleh}.`, id: milik ? ada.id : undefined }, { status: 409 });
    }
    throw e;
  }
}
