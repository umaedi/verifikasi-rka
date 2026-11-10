import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { devLoginEnabled } from "@/lib/env";
import { DevLogin } from "./DevLogin";

export const metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const user = await getCurrentUser();
  if (user) redirect(user.wajibGantiSandi ? "/akun/sandi" : user.role === "none" ? "/akses" : "/");
  const { error, nip } = await searchParams;
  const dev = devLoginEnabled();
  const [skpdList, bidangList] = dev
    ? await Promise.all([
      prisma.skpd.findMany({ where: { status: "aktif" }, orderBy: [{ urutan: "asc" }, { nama: "asc" }], select: { id: true, nama: true } }),
      prisma.bidang.findMany({ where: { aktif: true }, orderBy: [{ urutan: "asc" }, { nama: "asc" }], select: { id: true, skpdId: true, nama: true } }),
    ])
    : [[], []];
  // SSO SIAPTUBA tidak dipakai untuk saat ini; tombol muncul hanya bila dikonfigurasi
  const ssoSiap = Boolean(process.env.SIAPTUBA_CLIENT_ID && process.env.SIAPTUBA_BASE_URL);

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-md p-8">
        <div className="mb-6 flex items-center gap-3">
          <Image src="/logo-tuba.png" alt="Logo Tulang Bawang" width={36} height={49} priority />
          <div>
            <h1 className="text-xl font-bold">Verifikasi RKA</h1>
            <p className="text-xs text-muted">BPKAD Kabupaten Tulang Bawang</p>
          </div>
        </div>
        <p className="mb-6">Penyusunan dan pemeriksaan PRA-RKA terhadap kodefikasi dan nomenklatur Kepmendagri 050-5889/2021 beserta perubahannya.</p>
        {typeof error === "string" && (
          <div className="mb-4 rounded-md bg-danger-soft px-4 py-3 text-danger-ink" role="alert">{error}</div>
        )}
        <form action="/auth/masuk" method="post" className="space-y-4">
          <div>
            <label className="label" htmlFor="nip">NIP</label>
            <input id="nip" name="nip" inputMode="numeric" autoComplete="username" required maxLength={24}
              defaultValue={typeof nip === "string" ? nip : ""} className="input" placeholder="18 digit NIP" />
          </div>
          <div>
            <label className="label" htmlFor="sandi">Kata sandi</label>
            <input id="sandi" name="sandi" type="password" autoComplete="current-password" required className="input" />
          </div>
          <button className="btn btn-primary w-full justify-center py-2.5">Masuk</button>
          <p className="text-xs text-muted">Belum punya akun atau lupa kata sandi? Hubungi admin aplikasi di BPKAD.</p>
        </form>
        {ssoSiap && (
          <a href="/auth/siaptuba" className="btn btn-outline mt-4 w-full justify-center py-2.5">Masuk dengan akun SIAPTUBA</a>
        )}
        {dev && <DevLogin skpd={skpdList} bidang={bidangList} skpdAwal={skpdList.find((s) => s.nama.includes("Komunikasi"))?.id} />}
      </div>
    </main>
  );
}
