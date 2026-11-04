import { ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { devLoginEnabled } from "@/lib/env";

export const metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "none" ? "/akses" : "/");
  const { error } = await searchParams;
  const dev = devLoginEnabled();
  const ssoSiap = Boolean(process.env.SIAPTUBA_CLIENT_ID && process.env.SIAPTUBA_BASE_URL);

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-md p-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-white">
            <ShieldCheck size={26} />
          </span>
          <div>
            <h1 className="text-xl font-bold">Verifikasi RKA</h1>
            <p className="text-xs text-muted">Pemerintah Kabupaten Tulang Bawang</p>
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
            <p className="mb-3 text-xs text-muted">Aktif karena AUTH_DEV_LOGIN=true. Tidak tersedia di production.</p>
            <div className="flex gap-2">
              <select name="role" className="input" defaultValue="admin">
                <option value="admin">Admin</option>
                <option value="verifikator">Verifikator</option>
              </select>
              <button className="btn btn-outline whitespace-nowrap">Masuk (dev)</button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
