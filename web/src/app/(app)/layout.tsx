import { LogOut } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const inisial = user.nama.split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="min-h-screen">
      <Sidebar isAdmin={user.role === "admin"} />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 px-6 pt-3">
          <div className="card flex h-16 items-center justify-between px-5">
            <p className="text-sm text-muted">
              Master: Kepmendagri 050-5889/2021 + Perubahan I–IV ·{" "}
              <span className="font-medium text-warning-ink">menunggu validasi BPKAD</span>
            </p>
            <div className="flex items-center gap-3">
              <div className="text-right leading-tight">
                <p className="font-semibold text-heading">{user.nama}</p>
                <p className="text-xs text-muted">
                  {user.role === "admin" ? "Admin" : "Verifikator"}
                  {user.opdNama ? ` · ${user.opdNama}` : ""}
                </p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary">
                {inisial}
              </span>
              <form action="/auth/logout" method="post">
                <button className="btn btn-outline btn-sm" title="Keluar">
                  <LogOut size={16} />
                </button>
              </form>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
