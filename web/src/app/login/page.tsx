import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { devLoginEnabled } from "@/lib/env";

export const metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "none" ? "/akses" : "/");
  const { error } = await searchParams;
  const dev = devLoginEnabled();
  const skpdList = dev ? await prisma.skpd.findMany({ orderBy: [{ urutan: "asc" }, { nama: "asc" }], select: { id: true, nama: true } }) : [];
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
        <p className="mb-6">
          Pemeriksaan otomatis DPPA/RKA-SKPD terhadap kodefikasi dan nomenklatur Kepmendagri 050-5889/2021 beserta perubahannya.
        </p>
        {typeof error === "string" && (
          <div className="mb-4 rounded-md bg-danger-soft px-4 py-3 text-danger-ink">{error}</div>
        )}
        {ssoSiap ? (
          <a href="/auth/siaptuba" className="btn btn-primary w-full justify-center py-2.5">
            Masuk dengan akun SIAPTUBA
          </a>
        ) : (
          <div className="rounded-md bg-warning-soft px-4 py-3 text-warning-ink">
            SSO SIAPTUBA belum dikonfigurasi (SIAPTUBA_BASE_URL, SIAPTUBA_CLIENT_ID, SIAPTUBA_CLIENT_SECRET, APP_URL).
          </div>
        )}
        {dev && (
          <form action="/auth/dev" method="post" className="mt-6 border-t border-dashed border-line pt-5">
            <p className="label">Login pengembangan</p>
            <p className="mb-3 text-xs text-muted">Aktif karena AUTH_DEV_LOGIN=true. Hanya untuk pengembangan dan server uji coba.</p>
            <div className="space-y-2">
              <select name="role" className="input" defaultValue="operator_skpd">
                <option value="operator_skpd">Operator SKPD</option>
                <option value="verifikator_bapperida">Verifikator BAPPERIDA</option>
                <option value="verifikator_bpkad">Verifikator BPKAD</option>
                <option value="admin">Admin</option>
              </select>
              <select name="skpdId" className="input" defaultValue={skpdList.find((s) => s.nama.includes("Komunikasi"))?.id}>
                {skpdList.map((s) => <option key={s.id} value={s.id}>{s.nama}</option>)}
              </select>
              <p className="text-xs text-muted">SKPD hanya dipakai untuk peran Operator SKPD.</p>
              <button className="btn btn-outline w-full justify-center">Masuk (dev)</button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
