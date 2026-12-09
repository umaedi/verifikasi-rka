import { AppShell } from "@/components/AppShell";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PERAN_LABEL } from "@/lib/peran";
import { identitasJejak, tandaAirAktif, waktuJejak } from "@/lib/watermark";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [skpd, bidang] = await Promise.all([
    user.skpdId ? prisma.skpd.findUnique({ where: { id: user.skpdId }, select: { nama: true } }) : null,
    user.bidangId ? prisma.bidang.findUnique({ where: { id: user.bidangId }, select: { nama: true } }) : null,
  ]);
  const opd = [bidang?.nama, skpd?.nama ?? user.opdNama].filter(Boolean).join(", ") || null;
  return (
    <AppShell
      role={user.role}
      pengguna={{ nama: user.nama, peran: PERAN_LABEL[user.role], opd, punyaSandi: !!user.passwordHash }}
      // semua halaman setelah login memuat atau dapat memuat angka anggaran: tanda air di area konten
      jejak={tandaAirAktif() ? { identitas: identitasJejak(user), waktuAwal: waktuJejak() } : null}
    >
      {children}
    </AppShell>
  );
}
