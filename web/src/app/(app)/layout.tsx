import { AppShell } from "@/components/AppShell";
import { Watermark } from "@/components/Watermark";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PERAN_LABEL } from "@/lib/peran";
import { identitasJejak, waktuJejak } from "@/lib/watermark";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [skpd, bidang] = await Promise.all([
    user.skpdId ? prisma.skpd.findUnique({ where: { id: user.skpdId }, select: { nama: true } }) : null,
    user.bidangId ? prisma.bidang.findUnique({ where: { id: user.bidangId }, select: { nama: true } }) : null,
  ]);
  const opd = [bidang?.nama, skpd?.nama ?? user.opdNama].filter(Boolean).join(", ") || null;
  return (
    <>
      <AppShell
        role={user.role}
        pengguna={{ nama: user.nama, peran: PERAN_LABEL[user.role], opd, punyaSandi: !!user.passwordHash }}
      >
        {children}
      </AppShell>
      {/* semua halaman setelah login memuat angka anggaran atau dapat memuatnya: tanda air global */}
      <Watermark identitas={identitasJejak(user)} waktuAwal={waktuJejak()} />
    </>
  );
}
