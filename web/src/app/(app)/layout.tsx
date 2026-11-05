import { Sidebar } from "@/components/Sidebar";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  return (
    <div className="min-h-screen">
      <Sidebar
        isAdmin={user.role === "admin"}
        pengguna={{
          nama: user.nama,
          peran: user.role === "admin" ? "Admin" : "Verifikator",
          opd: user.opdNama,
        }}
      />
      <div className="lg:pl-64">
        <main className="mx-auto max-w-[1440px] px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
