import { Sidebar } from "@/components/Sidebar";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PERAN_LABEL } from "@/lib/peran";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [skpd, bidang] = await Promise.all([
    user.skpdId ? prisma.skpd.findUnique({ where: { id: user.skpdId }, select: { nama: true } }) : null,
    user.bidangId ? prisma.bidang.findUnique({ where: { id: user.bidangId }, select: { nama: true } }) : null,
  ]);
  const opd = [bidang?.nama, skpd?.nama ?? user.opdNama].filter(Boolean).join(", ") || null;
  return (
    <div className="min-h-screen">
      <Sidebar
        role={user.role}
        pengguna={{ nama: user.nama, peran: PERAN_LABEL[user.role], opd, punyaSandi: !!user.passwordHash }}
      />
      <div className="lg:pl-64">
        <main className="mx-auto max-w-[1440px] px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
