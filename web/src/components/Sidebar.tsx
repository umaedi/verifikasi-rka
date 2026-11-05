"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenCheck, Database, FileUp, LayoutDashboard, Users } from "lucide-react";

const MENU = [
  { header: "Verifikasi" },
  { href: "/", label: "Beranda", icon: LayoutDashboard },
  { href: "/unggah", label: "Unggah Dokumen", icon: FileUp },
  { header: "Pengetahuan" },
  { href: "/cara-kerja", label: "Cara Kerja", icon: BookOpenCheck },
  { href: "/master", label: "Master Data", icon: Database },
] as const;

export function Sidebar({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  const items = isAdmin
    ? [...MENU, { header: "Admin" } as const, { href: "/admin/pengguna", label: "Pengguna", icon: Users } as const]
    : MENU;
  const aktif = (href: string) =>
    href === "/" ? path === "/" || path.startsWith("/dokumen") : path.startsWith(href);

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
        {items.map((m, i) =>
          "header" in m ? (
            <p key={i} className="mt-5 mb-2 px-3 text-[0.75rem] uppercase tracking-wider text-muted">
              {m.header}
            </p>
          ) : (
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
          ),
        )}
      </nav>
      <div className="border-t border-line px-6 py-3 text-xs text-muted">
        Bagian dari portal <span className="font-semibold text-heading">SIAPTUBA</span>
      </div>
    </aside>
  );
}
