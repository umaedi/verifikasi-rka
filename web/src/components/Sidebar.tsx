"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BookOpenCheck, Building2, PanelLeftClose, PanelLeftOpen, Wallet, ClipboardList, Database, FilePlus2, FileSearch, FileUp, KeyRound, LayoutDashboard, LogOut, Users } from "lucide-react";
import type { Role } from "@/generated/prisma/enums";
import { NAMA_APLIKASI } from "@/lib/aplikasi";
import { TAHUN_PRA_RKA } from "@/lib/tahun";

type Item = { href: string; label: string; icon: typeof LayoutDashboard; peran: readonly Role[] };
type Grup = { header: string; items: Item[] };

const SEMUA: readonly Role[] = ["admin", "operator_skpd", "kepala_bidang", "kepala_skpd", "verifikator_bapperida", "verifikator_bpkad"];

/** Menu yang saat diklik otomatis menciutkan sidebar (halaman butuh ruang lebar). */
const CIUT_OTOMATIS = new Set(["/pra-rka", "/pra-rka/baru"]);

const MENU: Grup[] = [
  {
    header: `PRA-RKA ${TAHUN_PRA_RKA}`,
    items: [
      { href: "/", label: "Beranda", icon: LayoutDashboard, peran: SEMUA },
      { href: "/pra-rka", label: "Daftar PRA-RKA", icon: ClipboardList, peran: SEMUA },
      { href: "/pra-rka/baru", label: "Susun PRA-RKA", icon: FilePlus2, peran: ["operator_skpd", "kepala_bidang"] },
      { href: "/pagu", label: "Pagu SKPD", icon: Wallet, peran: ["verifikator_bapperida", "admin"] },
    ],
  },
  {
    header: "SKPD",
    items: [
      { href: "/pagu-skpd", label: "Pagu SKPD", icon: Wallet, peran: ["kepala_skpd"] },
      { href: "/bidang", label: "Bidang", icon: Building2, peran: ["kepala_skpd"] },
      { href: "/pengguna-skpd", label: "Pengguna", icon: Users, peran: ["kepala_skpd"] },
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

/** Tooltip nama menu saat sidebar diciutkan: muncul di samping kanan ikon ketika kursor/fokus ada di menu. */
function Tip({ children }: { children: ReactNode }) {
  return (
    <span className="pointer-events-none absolute top-1/2 left-full z-40 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-heading px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-[0_2px_6px_rgba(34,52,70,0.35)] transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
      {children}
    </span>
  );
}

export function Sidebar({ role, pengguna, ciut, onToggle }: {
  role: Role;
  pengguna: { nama: string; peran: string; opd: string | null; punyaSandi: boolean };
  ciut: boolean;
  onToggle: () => void;
}) {
  const path = usePathname();
  const grup = MENU.map((g) => ({ ...g, items: g.items.filter((m) => m.peran.includes(role)) })).filter((g) => g.items.length);
  const aktif = (href: string) =>
    href === "/" ? path === "/"
      : href === "/pra-rka" ? path === "/pra-rka" || (path.startsWith("/pra-rka/") && path !== "/pra-rka/baru")
      : href === "/verifikasi" ? path.startsWith("/verifikasi") || path.startsWith("/dokumen")
      : path === href || path.startsWith(`${href}/`);
  const inisial = pengguna.nama.split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();
  const labelToggle = ciut ? "Tampilkan menu" : "Sembunyikan menu";

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-20 hidden flex-col bg-white shadow-[0_0.125rem_0.375rem_0_rgba(161,172,184,0.12)] transition-[width] duration-200 lg:flex ${
        ciut ? "w-[4.5rem]" : "w-64"
      }`}
    >
      <Link href="/" title="Beranda" className={`flex h-[78px] shrink-0 items-center ${ciut ? "justify-center" : "gap-2.5 px-6"}`}>
        <Image src="/logo-tuba.png" alt="Logo Tulang Bawang" width={25} height={34} priority />
        {!ciut && (
          <span className="flex flex-col">
            <span className="text-[1.05rem] leading-tight font-bold tracking-tight text-heading">{NAMA_APLIKASI}</span>
            <span className="text-[0.68rem] tracking-wide text-muted">BPKAD Kab. Tulang Bawang</span>
          </span>
        )}
      </Link>

      {/* nav bisa meluber ke samping saat ciut agar tooltip tidak terpotong oleh scroll container */}
      <nav className={`flex-1 px-3 pb-6 ${ciut ? "overflow-visible" : "overflow-y-auto"}`}>
        {grup.map((g, gi) => (
          <div key={g.header}>
            {ciut ? (
              gi > 0 && <div className="mx-2 my-2 border-t border-line" />
            ) : (
              <p className="mt-5 mb-2 px-3 text-[0.75rem] uppercase tracking-wider text-muted">{g.header}</p>
            )}
            {g.items.map((m) => (
              <Link
                key={m.href}
                href={m.href}
                aria-label={ciut ? m.label : undefined}
                onClick={() => {
                  if (!ciut && CIUT_OTOMATIS.has(m.href)) onToggle();
                }}
                className={`group relative mb-0.5 flex items-center rounded-md py-2.5 transition ${
                  ciut ? "justify-center px-0" : "gap-3 px-4"
                } ${
                  aktif(m.href) ? "bg-primary-soft font-semibold text-primary" : "text-body hover:bg-page"
                }`}
              >
                {/* garis penanda menu aktif di sisi kanan, seperti sidebar SIAPTUBA */}
                {aktif(m.href) && (
                  <span className="absolute top-1/2 -right-3 h-10 w-1 -translate-y-1/2 rounded-l-md bg-primary" />
                )}
                <m.icon size={19} className="shrink-0" />
                {ciut ? <Tip>{m.label}</Tip> : m.label}
              </Link>
            ))}
          </div>
        ))}
      </nav>

      {/* tombol ciut/tampil, menempel tepat di atas section profil pengguna */}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!ciut}
        title={labelToggle}
        aria-label={labelToggle}
        className={`group relative flex w-full shrink-0 items-center border-t border-line text-body transition hover:bg-page hover:text-primary ${
          ciut ? "justify-center px-0 py-2.5" : "gap-3 px-7 py-2.5"
        }`}
      >
        {ciut ? <PanelLeftOpen size={19} className="shrink-0" /> : <PanelLeftClose size={19} className="shrink-0" />}
        {ciut ? <Tip>{labelToggle}</Tip> : labelToggle}
      </button>

      <div className={`shrink-0 border-t border-line ${ciut ? "px-2 py-3" : "px-4 py-3"}`}>
        {!ciut && (
          <p className="mb-3 px-2 text-[0.7rem] leading-snug text-muted">
            Master Kepmendagri 050-5889/2021 + Perubahan I–IV ·{" "}
            <span className="font-medium text-warning-ink">menunggu validasi BPKAD</span>
          </p>
        )}
        <div className={`flex items-center gap-2.5 rounded-md bg-page ${ciut ? "flex-col px-1 py-2" : "px-2 py-2"}`}>
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary"
            title={ciut ? pengguna.nama : undefined}
          >
            {inisial}
          </span>
          {!ciut && (
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate font-semibold text-heading" title={pengguna.nama}>{pengguna.nama}</p>
              <p className="truncate text-xs text-muted" title={pengguna.opd ?? undefined}>
                {pengguna.peran}
                {pengguna.opd ? ` · ${pengguna.opd}` : ""}
              </p>
            </div>
          )}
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
