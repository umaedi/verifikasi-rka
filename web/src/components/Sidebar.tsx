"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenCheck, Building2, Wallet, ClipboardList, Database, FilePlus2, FileSearch, FileUp, KeyRound, LayoutDashboard, LogOut, Users } from "lucide-react";
import type { Role } from "@/generated/prisma/enums";

type Item = { href: string; label: string; icon: typeof LayoutDashboard; peran: readonly Role[] };
type Grup = { header: string; items: Item[] };

const SEMUA: readonly Role[] = ["admin", "operator_skpd", "kepala_bidang", "kepala_skpd", "verifikator_bapperida", "verifikator_bpkad"];

const MENU: Grup[] = [
  {
    header: "PRA-RKA 2027",
    items: [
      { href: "/", label: "Beranda", icon: LayoutDashboard, peran: SEMUA },
      { href: "/pra-rka", label: "Daftar PRA-RKA", icon: ClipboardList, peran: SEMUA },
      { href: "/pra-rka/baru", label: "Susun PRA-RKA", icon: FilePlus2, peran: ["operator_skpd"] },
      { href: "/pagu", label: "Pagu SKPD", icon: Wallet, peran: ["verifikator_bapperida", "admin"] },
    ],
  },
  {
    header: "SKPD",
    items: [
      { href: "/pagu-bidang", label: "Pagu Bidang", icon: Wallet, peran: ["kepala_skpd"] },
      { href: "/bidang", label: "Bidang", icon: Building2, peran: ["kepala_skpd"] },
    ],
  },
  {
    header: "Verifikasi SIPD",
    items: [
      { href: "/verifikasi", label: "Hasil Verifikasi", icon: FileSearch, peran: ["admin", "verifikator_bpkad"] },
      { href: "/unggah", label: "Unggah Dokumen", icon: FileUp, peran: ["admin", "verifikator_bpkad"] },
    ],
  },
  {
    header: "Pengetahuan",
    items: [
      { href: "/cara-kerja", label: "Cara Kerja", icon: BookOpenCheck, peran: SEMUA },
      { href: "/master", label: "Master Data", icon: Database, peran: SEMUA },
    ],
  },
  {
    header: "Admin",
    items: [
      { href: "/admin/pengguna", label: "Pengguna", icon: Users, peran: ["admin"] },
      { href: "/admin/skpd", label: "SKPD & Bidang", icon: Building2, peran: ["admin"] },
    ],
  },
];

export function Sidebar({ role, pengguna }: {
  role: Role;
  pengguna: { nama: string; peran: string; opd: string | null; punyaSandi: boolean };
}) {
  const path = usePathname();
  const grup = MENU.map((g) => ({ ...g, items: g.items.filter((m) => m.peran.includes(role)) })).filter((g) => g.items.length);
  const aktif = (href: string) =>
    href === "/" ? path === "/"
      : href === "/pra-rka" ? path === "/pra-rka" || (path.startsWith("/pra-rka/") && path !== "/pra-rka/baru")
      : href === "/verifikasi" ? path.startsWith("/verifikasi") || path.startsWith("/dokumen")
      : path === href || path.startsWith(`${href}/`);
  const inisial = pengguna.nama.split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();

  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col bg-white shadow-[0_0.125rem_0.375rem_0_rgba(161,172,184,0.12)] lg:flex">
      <Link href="/" className="flex h-[78px] items-center gap-2.5 px-6">
        <Image src="/logo-tuba.png" alt="Logo Tulang Bawang" width={25} height={34} priority />
        <span className="flex flex-col">
          <span className="text-[1.05rem] leading-tight font-bold tracking-tight text-heading">VERIFIKASI RKA</span>
          <span className="text-[0.68rem] tracking-wide text-muted">BPKAD Kab. Tulang Bawang</span>
        </span>
      </Link>
      <nav className="flex-1 overflow-y-auto px-3 pb-6">
        {grup.map((g) => (
          <div key={g.header}>
            <p className="mt-5 mb-2 px-3 text-[0.75rem] uppercase tracking-wider text-muted">{g.header}</p>
            {g.items.map((m) => (
              <Link
                key={m.href}
                href={m.href}
                className={`relative mb-0.5 flex items-center gap-3 rounded-md px-4 py-2.5 transition ${
                  aktif(m.href) ? "bg-primary-soft font-semibold text-primary" : "text-body hover:bg-page"
                }`}
              >
                {/* garis penanda menu aktif di sisi kanan, seperti sidebar SIAPTUBA */}
                {aktif(m.href) && (
                  <span className="absolute top-1/2 -right-3 h-10 w-1 -translate-y-1/2 rounded-l-md bg-primary" />
                )}
                <m.icon size={19} />
                {m.label}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="border-t border-line px-4 py-3">
        <p className="mb-3 px-2 text-[0.7rem] leading-snug text-muted">
          Master Kepmendagri 050-5889/2021 + Perubahan I–IV ·{" "}
          <span className="font-medium text-warning-ink">menunggu validasi BPKAD</span>
        </p>
        <div className="flex items-center gap-2.5 rounded-md bg-page px-2 py-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
            {inisial}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate font-semibold text-heading" title={pengguna.nama}>{pengguna.nama}</p>
            <p className="truncate text-xs text-muted" title={pengguna.opd ?? undefined}>
              {pengguna.peran}
              {pengguna.opd ? ` · ${pengguna.opd}` : ""}
            </p>
          </div>
          {pengguna.punyaSandi && (
            <Link href="/akun/sandi" className="btn btn-outline btn-sm !px-2" title="Ganti kata sandi" aria-label="Ganti kata sandi">
              <KeyRound size={16} />
            </Link>
          )}
          <form action="/auth/logout" method="post">
            <button className="btn btn-outline btn-sm !px-2" title="Keluar" aria-label="Keluar">
              <LogOut size={16} />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
