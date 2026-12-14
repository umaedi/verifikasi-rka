import { CheckCircle2, ShieldAlert } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui";
import { audit, getCurrentUser, lanjutAman } from "@/lib/auth";
import { NAMA_APLIKASI } from "@/lib/aplikasi";
import { prisma } from "@/lib/db";
import { bisaLihat, REF_AKSES } from "@/lib/praRka";
import { labelTahap } from "@/lib/tahap";
import { hashSnapshot, sha256 } from "@/lib/tandaTangan";

export const metadata = { title: "Verifikasi tanda tangan" };

const WAKTU = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "long", timeStyle: "medium", timeZone: "Asia/Jakarta",
});

/**
 * Halaman tujuan QR tanda tangan elektronik (D56). Wajib login; menampilkan identitas
 * penanda tangan, waktu, dan hasil cek ulang hash versi isian, tanpa nilai anggaran.
 */
export default async function VerifikasiPage({ params }: PageProps<"/v/[id]">) {
  const { id } = await params;
  const jalur = lanjutAman(`/v/${id}`);
  if (!jalur) notFound();
  const user = await getCurrentUser();
  if (!user) redirect(`/login?lanjut=${encodeURIComponent(jalur)}`);
  if (user.wajibGantiSandi) redirect("/akun/sandi");
  if (user.role === "none") redirect("/akses");

  const t = await prisma.praRkaTandaTangan.findUnique({
    where: { id },
    select: {
      id: true, tahap: true, versi: true, nama: true, nip: true, jabatan: true, createdAt: true,
      gambar: true, gambarSha256: true, snapshotSha256: true,
      praRka: { select: { ...REF_AKSES, id: true, versi: true, subKegiatanKode: true, hierarki: true, skpd: { select: { nama: true } } } },
    },
  });
  await audit(user.id, "verifikasi_ttd", "pra_rka_tanda_tangan", id, { ditemukan: !!t });

  const snap = t ? await prisma.praRkaVersi.findUnique({ where: { praRkaId_versi: { praRkaId: t.praRka.id, versi: t.versi } } }) : null;
  const isianUtuh = !!(t && snap && hashSnapshot(snap.snapshot) === t.snapshotSha256);
  const gambarUtuh = !!(t && sha256(Buffer.from(t.gambar)) === t.gambarSha256);
  const sah = isianUtuh && gambarUtuh;
  const sub = t && Array.isArray(t.praRka.hierarki)
    ? (t.praRka.hierarki as { label?: string; uraian?: string }[]).find((h) => h.label === "Sub Kegiatan")?.uraian
    : null;

  return (
    <main className="min-h-screen bg-page px-4 py-10">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center gap-3">
          <Image src="/logo-tuba.png" alt="" width={36} height={44} />
          <div>
            <p className="font-semibold text-heading">{NAMA_APLIKASI}</p>
            <p className="text-xs text-muted">Verifikasi tanda tangan elektronik PRA-RKA</p>
          </div>
        </div>

        <div className="rounded-lg border border-line bg-white p-6 shadow-sm">
          {!t ? (
            <div className="flex gap-3">
              <ShieldAlert className="shrink-0 text-danger" size={28} />
              <div>
                <p className="font-semibold text-danger-ink">Tanda tangan tidak ditemukan</p>
                <p className="mt-1 text-sm">Kode QR ini tidak terdaftar di {NAMA_APLIKASI}. Dokumen yang memuatnya tidak dapat dianggap sah.</p>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-5 flex gap-3">
                {sah ? <CheckCircle2 className="shrink-0 text-success" size={28} /> : <ShieldAlert className="shrink-0 text-danger" size={28} />}
                <div>
                  <p className={`font-semibold ${sah ? "text-success-ink" : "text-danger-ink"}`}>
                    {sah ? "Tanda tangan sah" : "Tanda tangan tidak cocok dengan data tersimpan"}
                  </p>
                  <p className="mt-1 text-sm">
                    {sah
                      ? `Tercatat di ${NAMA_APLIKASI} dan terikat pada isian PRA-RKA versi ${t.versi} yang tidak berubah sejak ditandatangani.`
                      : "Hash isian atau tanda tangan tidak sama dengan saat ditandatangani. Hubungi BPKAD."}
                  </p>
                </div>
              </div>
              <dl className="grid grid-cols-[9rem_1fr] gap-x-3 gap-y-2 text-sm">
                <dt className="text-muted">Penanda tangan</dt><dd className="font-semibold text-heading">{t.nama}</dd>
                <dt className="text-muted">NIP</dt><dd>{t.nip ?? "-"}</dd>
                <dt className="text-muted">Jabatan</dt><dd>{t.jabatan ?? "-"}</dd>
                <dt className="text-muted">Tahap</dt><dd>{labelTahap(t.tahap)}</dd>
                <dt className="text-muted">Waktu</dt><dd>{WAKTU.format(t.createdAt)} WIB</dd>
                <dt className="text-muted">SKPD</dt><dd>{t.praRka.skpd.nama}</dd>
                <dt className="text-muted">Sub kegiatan</dt><dd>{t.praRka.subKegiatanKode}{sub ? ` ${sub}` : ""}</dd>
                <dt className="text-muted">Versi</dt>
                <dd>
                  {t.versi}{" "}
                  {t.versi === t.praRka.versi
                    ? <Badge tone="success">versi terkini</Badge>
                    : <Badge tone="warning">PRA-RKA sudah berlanjut ke versi {t.praRka.versi}</Badge>}
                </dd>
                <dt className="text-muted">Hash isian</dt><dd className="break-all font-mono text-xs">{t.snapshotSha256}</dd>
              </dl>
              {bisaLihat(user, t.praRka) && (
                <Link href={`/pra-rka/${t.praRka.id}`} className="btn btn-outline mt-6">Buka PRA-RKA</Link>
              )}
            </>
          )}
        </div>
        <p className="mt-4 text-center text-xs text-muted">
          Tanda tangan elektronik aplikasi, bukan sertifikat elektronik BSrE. Dibuka oleh {user.nama}.
        </p>
      </div>
    </main>
  );
}
