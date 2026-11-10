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

const NAMA_TAHAP: Partial<Record<PraRkaStatus, string>> = {
  DIAJUKAN_KABID: "Kepala Bidang", DIAJUKAN_KADIS: "Kepala SKPD", DIAJUKAN_BAPPERIDA: "BAPPERIDA", DIAJUKAN_BPKAD: "BPKAD",
};

/** Pesan per peristiwa alur PRA-RKA (D44). Penerima dipilih per peran, SKPD, dan bidang. */
function pesanAlur(aksi: string, dari: PraRkaStatus, ke: PraRkaStatus, p: PraRingkas, versi: number, catatan?: string): Pesan[] {
  const sub = potong(namaSub(p), 120);
  const nilai = `versi ${versi}, ${rupiah(Number(p.totalAnggaran))}`;
  // operator bidang penyusun; PRA-RKA lama tanpa bidang: pembuatnya
  const operator: Kepada = p.bidangId != null
    ? { role: "operator_skpd", skpdId: p.skpdId, bidangId: p.bidangId }
    : { role: "operator_skpd", userId: p.dibuatOlehId };
  const kepada = (s: PraRkaStatus): Kepada =>
    s === "DIAJUKAN_KABID" ? { role: "kepala_bidang", skpdId: p.skpdId, bidangId: p.bidangId }
      : s === "DIAJUKAN_KADIS" ? { role: "kepala_skpd", skpdId: p.skpdId }
      : { role: s === "DIAJUKAN_BPKAD" ? "verifikator_bpkad" : "verifikator_bapperida" };
  const menunggu = (s: PraRkaStatus) =>
    s === "DIAJUKAN_KABID" || s === "DIAJUKAN_KADIS" ? `menunggu persetujuan ${NAMA_TAHAP[s]}` : `menunggu pemeriksaan ${NAMA_TAHAP[s]}`;

  if (aksi === "ajukan") {
    return [{ event: "pra_rka.diajukan", judul: `PRA-RKA ${menunggu(ke)}`, isi: `${p.skpd.nama} mengajukan ${sub} (${nilai}).`, kepada: kepada(ke) }];
  }
  if (aksi === "kembalikan") {
    return [{
      event: "pra_rka.dikembalikan", judul: "PRA-RKA perlu revisi",
      isi: `${NAMA_TAHAP[dari] ?? "Pemeriksa"} mengembalikan ${sub}${catatan ? `: ${potong(catatan, 200)}` : "; lihat catatan per bagian."}`,
      kepada: operator,
    }];
  }
  if (ke === "DISETUJUI") {
    return [{
      event: "pra_rka.disetujui", judul: "PRA-RKA disetujui, siap diinput ke SIPD",
      isi: `BPKAD menyetujui ${sub} (${rupiah(Number(p.totalAnggaran))}). Silakan input ke SIPD lalu unggah cetakannya untuk pencocokan.`,
      kepada: operator,
    }];
  }
  if (dari === "DIAJUKAN_KABID") {
    return [{ event: "pra_rka.disetujui_kabid", judul: `PRA-RKA ${menunggu(ke)}`, isi: `Kepala Bidang menyetujui ${sub} (${nilai}).`, kepada: kepada(ke) }];
  }
  if (dari === "DIAJUKAN_KADIS") {
    return [
      { event: "pra_rka.diteruskan", judul: `PRA-RKA ${menunggu(ke)}`, isi: `Kepala ${p.skpd.nama} meneruskan ${sub} (${nilai}).`, kepada: kepada(ke) },
      { event: "pra_rka.disetujui_kadis", judul: "PRA-RKA disetujui Kepala SKPD", isi: `${sub} diteruskan ke ${NAMA_TAHAP[ke]} untuk diperiksa.`, kepada: operator },
    ];
  }
  return [
    { event: "pra_rka.diteruskan", judul: `PRA-RKA ${menunggu(ke)}`, isi: `BAPPERIDA menyetujui ${sub} dari ${p.skpd.nama} (${nilai}).`, kepada: kepada(ke) },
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
    await catat(tx, m, pra, ke, versi, base ? `${base}/pra-rka/${pra.id}` : null);
  }
}

/** Satu baris outbox; penerima = akun SIAPTUBA dari akun aplikasi yang cocok. */
async function catat(tx: Tx, m: Pesan, pra: PraRingkas, status: PraRkaStatus, versi: number, url: string | null) {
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
      event: m.event, praRkaId: pra.id, judul: m.judul, isi: m.isi, url,
      penerima, data: { pra_rka_id: pra.id, status, versi },
      ...(penerima.length ? {} : { status: "DILEWATI", galat: `Tidak ada akun ${k.role} bertaut SIAPTUBA (${users.length} akun lokal/dev).` }),
    },
  });
}

/** Notifikasi penghapusan PRA-RKA oleh Kepala SKPD ke operator bidangnya (dicatat sebelum baris dihapus). */
export async function antrekanNotifikasiHapus(tx: Tx, pra: PraRingkas & { status: PraRkaStatus; versi: number }, alasan: string) {
  const m: Pesan = {
    event: "pra_rka.dihapus", judul: "PRA-RKA dihapus Kepala SKPD",
    isi: `${potong(namaSub(pra), 120)} dihapus Kepala ${pra.skpd.nama}: ${potong(alasan, 200)}`,
    kepada: pra.bidangId != null ? { role: "operator_skpd", skpdId: pra.skpdId, bidangId: pra.bidangId } : { role: "operator_skpd", userId: pra.dibuatOlehId },
  };
  await catat(tx, m, pra, pra.status, pra.versi, null);
}
