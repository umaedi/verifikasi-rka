import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { devLoginEnabled } from "@/lib/env";
import { TAHUN_PRA_RKA } from "@/lib/praRka";
import { DevLogin } from "./DevLogin";
import { FormMasuk } from "./FormMasuk";

export const metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const user = await getCurrentUser();
  if (user)
    redirect(
      user.wajibGantiSandi
        ? "/akun/sandi"
        : user.role === "none"
          ? "/akses"
          : "/",
    );
  const { error, nip } = await searchParams;
  const dev = devLoginEnabled();
  const [skpdList, bidangList] = dev
    ? await Promise.all([
        prisma.skpd.findMany({
          where: { status: "aktif" },
          orderBy: [{ urutan: "asc" }, { nama: "asc" }],
          select: { id: true, nama: true },
        }),
        prisma.bidang.findMany({
          where: { aktif: true },
          orderBy: [{ urutan: "asc" }, { nama: "asc" }],
          select: { id: true, skpdId: true, nama: true },
        }),
      ])
    : [[], []];
  // SSO SIAPTUBA tidak dipakai untuk saat ini; tombol muncul hanya bila dikonfigurasi
  const ssoSiap = Boolean(
    process.env.SIAPTUBA_CLIENT_ID && process.env.SIAPTUBA_BASE_URL,
  );

  return (
    // latar bertitik + cahaya lembut, kartu terbelah: branding (kiri) dan form (kanan)
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f8fafc] bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] bg-[size:24px_24px] px-4 py-8 sm:p-8">
      <div aria-hidden className="pointer-events-none absolute -top-[10%] -left-[10%] h-1/2 w-1/2 rounded-full bg-[radial-gradient(circle,rgba(22,160,133,0.12)_0%,rgba(22,160,133,0)_70%)] blur-[80px]" />
      <div aria-hidden className="pointer-events-none absolute -right-[10%] -bottom-[10%] h-3/5 w-3/5 rounded-full bg-[radial-gradient(circle,rgba(14,98,81,0.08)_0%,rgba(14,98,81,0)_75%)] blur-[100px]" />

      <div className="relative z-10 flex w-full max-w-[900px] flex-col overflow-hidden rounded-2xl border border-line bg-white md:flex-row">
        <aside className="relative flex min-w-0 flex-col justify-between overflow-hidden bg-gradient-to-br from-[#1abc9c] via-[#16a085] to-[#0e6251] p-8 text-white md:basis-1/2 md:p-12">
          <span aria-hidden className="pointer-events-none absolute -top-20 -left-20 h-64 w-64 rounded-full bg-white opacity-20 blur-[44px]" />
          <span aria-hidden className="pointer-events-none absolute -right-22 -bottom-22 h-72 w-72 rounded-full bg-[#48c9b0] opacity-40 blur-[44px]" />

          <div className="relative z-10">
            <div className="mb-8 flex flex-col items-center gap-3 text-center">
              <div className="flex h-20 items-center justify-center">
                <Image src="/logo-tuba.png" alt="Logo Kabupaten Tulang Bawang" width={59} height={80} priority />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-[0.06em] text-white uppercase">Verifikasi RKA</h1>
                <p className="text-xs font-medium tracking-[0.18em] text-white/80 uppercase">BPKAD Kabupaten Tulang Bawang</p>
              </div>
            </div>
            <h2 className="mb-4 text-center text-xl leading-snug font-bold text-white">Penyusunan &amp; Pemeriksaan PRA-RKA Terpadu</h2>
            <p className="mt-6 text-center text-sm leading-relaxed text-white/85">
              Susun PRA-RKA per bidang, pra-cek otomatis terhadap kodefikasi dan nomenklatur Kepmendagri 050-5889/2021
              beserta perubahannya, lalu setujui berjenjang hingga siap diinput ke SIPD.
            </p>
          </div>

          <div className="relative z-10 mt-8 border-t border-white/20 pt-6 text-center text-xs font-medium text-white/80">
            Tahun Anggaran {TAHUN_PRA_RKA}
          </div>
        </aside>

        <section className="flex min-w-0 flex-col justify-center p-8 md:basis-1/2 md:p-12">
          <div className="mb-8">
            <h3 className="mb-2 text-2xl font-bold text-heading">Selamat Datang</h3>
            <p className="text-sm text-muted">Masuk dengan NIP dan kata sandi akun Anda.</p>
          </div>
          {typeof error === "string" && (
            <div className="mb-5 rounded-[10px] bg-danger-soft px-4 py-3 text-sm text-danger-ink" role="alert">{error}</div>
          )}
          <FormMasuk nipAwal={typeof nip === "string" ? nip : ""} />
          {ssoSiap && (
            <a href="/auth/siaptuba" className="btn btn-outline mt-4 w-full justify-center py-2.5">Masuk dengan akun SIAPTUBA</a>
          )}
          {dev && (
            <DevLogin skpd={skpdList} bidang={bidangList} skpdAwal={skpdList.find((s) => s.nama.includes("Komunikasi"))?.id} />
          )}
          <p className="mt-8 text-center text-xs text-muted">&copy; {new Date().getFullYear()} BPKAD Kabupaten Tulang Bawang</p>
        </section>
      </div>
    </main>
  );
}
