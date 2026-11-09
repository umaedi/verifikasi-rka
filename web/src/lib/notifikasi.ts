import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { PraRkaStatus, Role } from "@/generated/prisma/enums";
import { rupiah } from "@/lib/format";

type Tx = Prisma.TransactionClient;

type PraRingkas = {
  id: string;
  skpdId: number;
  bidangId: number | null;
  dibuatOlehId: string;
  subKegiatanKode: string;
  hierarki: Prisma.JsonValue;
  totalAnggaran: bigint;
  skpd: { nama: string };
};

type Kepada = { role: Role; skpdId?: number; bidangId?: number | null; userId?: string };
type Pesan = { event: string; judul: string; isi: string; kepada: Kepada };

function namaSub(p: PraRingkas) {
  const h = Array.isArray(p.hierarki) ? (p.hierarki as { label?: string; uraian?: string }[]) : [];
  const sk = h.find((x) => x.label === "Sub Kegiatan");
  return sk?.uraian ? `${p.subKegiatanKode} ${sk.uraian}` : p.subKegiatanKode;
}

function potong(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/** Pesan per peristiwa alur PRA-RKA. Penerima dipilih per peran (dan SKPD). */
function pesanAlur(aksi: string, dari: PraRkaStatus, ke: PraRkaStatus, p: PraRingkas, versi: number, catatan?: string): Pesan[] {
  const sub = potong(namaSub(p), 120);
  // operator bidang penyusun; PRA-RKA lama tanpa bidang: pembuatnya
  const operator: Kepada = p.bidangId != null
    ? { role: "operator_skpd", skpdId: p.skpdId, bidangId: p.bidangId }
    : { role: "operator_skpd", userId: p.dibuatOlehId };
  const pemeriksa = (s: PraRkaStatus) => ({ role: s === "DIAJUKAN_BPKAD" ? "verifikator_bpkad" as const : "verifikator_bapperida" as const });
  if (aksi === "ajukan") {
    return [{
      event: "pra_rka.diajukan", judul: `PRA-RKA menunggu pemeriksaan ${ke === "DIAJUKAN_BPKAD" ? "BPKAD" : "BAPPERIDA"}`,
      isi: `${p.skpd.nama} mengajukan ${sub} (versi ${versi}, ${rupiah(Number(p.totalAnggaran))}).`, kepada: pemeriksa(ke),
    }];
  }
  const tahap = dari === "DIAJUKAN_BPKAD" ? "BPKAD" : "BAPPERIDA";
  if (aksi === "kembalikan") {
    return [{
      event: "pra_rka.dikembalikan", judul: "PRA-RKA perlu revisi",
      isi: `${tahap} mengembalikan ${sub}${catatan ? `: ${potong(catatan, 200)}` : "; lihat catatan per bagian."}`, kepada: operator,
    }];
  }
  if (ke === "DISETUJUI") {
    return [{
      event: "pra_rka.disetujui", judul: "PRA-RKA disetujui, siap diinput ke SIPD",
      isi: `BPKAD menyetujui ${sub} (${rupiah(Number(p.totalAnggaran))}). Silakan input ke SIPD lalu unggah cetakannya untuk pencocokan.`,
      kepada: operator,
    }];
  }
  return [
    {
      event: "pra_rka.diteruskan", judul: "PRA-RKA menunggu pemeriksaan BPKAD",
      isi: `BAPPERIDA menyetujui ${sub} dari ${p.skpd.nama} (versi ${versi}, ${rupiah(Number(p.totalAnggaran))}).`, kepada: pemeriksa(ke),
    },
    { event: "pra_rka.disetujui_bapperida", judul: "PRA-RKA disetujui BAPPERIDA", isi: `${sub} diteruskan ke BPKAD untuk diperiksa.`, kepada: operator },
  ];
}

/**
 * Catat notifikasi alur PRA-RKA ke outbox, dalam transaksi aksi. Hanya akun
 * yang tertaut SIAPTUBA (login SSO) yang dapat menerima push; tanpa penerima
 * baris dicatat DILEWATI agar tetap terlihat di log.
 */
export async function antrekanNotifikasiAlur(
  tx: Tx, aksi: string, dari: PraRkaStatus, ke: PraRkaStatus, pra: PraRingkas, versi: number, catatan?: string,
) {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  for (const m of pesanAlur(aksi, dari, ke, pra, versi, catatan)) {
    const k = m.kepada;
    const users = await tx.user.findMany({
      where: {
        role: k.role, aktif: true,
        ...(k.skpdId ? { skpdId: k.skpdId } : {}), ...(k.bidangId ? { bidangId: k.bidangId } : {}), ...(k.userId ? { id: k.userId } : {}),
      },
      select: { siaptubaId: true, nip: true },
    });
    // akun SIAPTUBA penerima: akun lokal lewat NIP -> pegawai.siaptuba_user_id; akun SSO lama
    // memakai siaptubaId (akun login dev "dev-…" tidak punya pasangan di SIAPTUBA)
    const nip = users.map((u) => u.nip).filter((x): x is string => !!x);
    const pegawai = nip.length ? await tx.pegawai.findMany({ where: { nip: { in: nip } }, select: { nip: true, siaptubaUserId: true } }) : [];
    const lewatNip = new Map(pegawai.map((g) => [g.nip, g.siaptubaUserId]));
    const penerima = [...new Set(users.map((u) => (u.nip ? lewatNip.get(u.nip) : null) ?? u.siaptubaId)
      .filter((x): x is string => !!x && !x.startsWith("dev-")))];
    await tx.notifikasiOutbox.create({
      data: {
        event: m.event, praRkaId: pra.id, judul: m.judul, isi: m.isi,
        url: base ? `${base}/pra-rka/${pra.id}` : null,
        penerima, data: { pra_rka_id: pra.id, status: ke, versi },
        ...(penerima.length ? {} : { status: "DILEWATI", galat: `Tidak ada akun ${m.kepada.role} bertaut SIAPTUBA (${users.length} akun lokal/dev).` }),
      },
    });
  }
}
