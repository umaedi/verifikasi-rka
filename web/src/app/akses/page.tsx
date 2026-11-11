import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { NAMA_APLIKASI } from "@/lib/aplikasi";

export const metadata = { title: "Menunggu akses" };

export default async function AksesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "none") redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card max-w-md p-8 text-center">
        <h1 className="mb-2 text-xl font-bold">Akun belum memiliki akses</h1>
        <p className="mb-6">
          Halo {user.nama}, login SIAPTUBA Anda berhasil, tetapi akun ini belum diberi peran di aplikasi {NAMA_APLIKASI}.
          Minta admin menambahkan peran Anda: operator SKPD, verifikator BAPPERIDA, atau verifikator BPKAD.
        </p>
        <form action="/auth/logout" method="post">
          <button className="btn btn-outline">Keluar</button>
        </form>
      </div>
    </main>
  );
}
