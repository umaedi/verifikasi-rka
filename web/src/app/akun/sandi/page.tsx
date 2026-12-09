import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { FormSandi } from "./FormSandi";

export const metadata = { title: "Ganti kata sandi" };

// Di luar layout aplikasi: akun dengan sandi sementara belum boleh membuka halaman lain.
export default async function GantiSandiPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-md p-8">
        <div className="mb-6 flex items-center gap-3">
          <Image src="/logo-tuba.png" alt="Logo Tulang Bawang" width={36} height={49} priority />
          <div>
            <h1 className="text-xl font-bold">Ganti kata sandi</h1>
            <p className="text-xs text-muted">{user.nama}{user.nip ? ` · NIP ${user.nip}` : ""}</p>
          </div>
        </div>
        {user.wajibGantiSandi && (
          <p className="mb-5 rounded-md bg-warning-soft px-4 py-3 text-sm text-warning-ink">
            Anda masuk dengan kata sandi sementara dari admin. Buat kata sandi baru sebelum melanjutkan.
          </p>
        )}
        {user.passwordHash ? <FormSandi wajib={user.wajibGantiSandi} />
          : <p className="text-sm text-muted">Akun ini tidak memakai kata sandi (akun pengembangan/SSO).</p>}
        <div className="mt-6 flex justify-between text-sm">
          {!user.wajibGantiSandi ? <Link href="/" className="text-primary hover:underline">← Kembali</Link> : <span />}
          <form action="/auth/logout" method="post"><button className="text-muted hover:text-danger-ink">Keluar</button></form>
        </div>
      </div>
    </main>
  );
}
