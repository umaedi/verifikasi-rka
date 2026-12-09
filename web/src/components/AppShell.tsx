"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { Sidebar } from "@/components/Sidebar";
import { Watermark } from "@/components/Watermark";
import type { Role } from "@/generated/prisma/enums";

const KUNCI = "sidebar-ciut";
const EVENT = "sidebar-ciut:berubah";

function langganan(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function baca() {
  try {
    return localStorage.getItem(KUNCI) === "1";
  } catch {
    return false;
  }
}

const dariServer = () => false;

/**
 * Pembungkus tata letak: menyimpan status ciut/tampil sidebar agar padding konten
 * ikut menyesuaikan. Pilihan disimpan di localStorage supaya bertahan saat muat ulang.
 */
export function AppShell({ role, pengguna, jejak, children }: {
  role: Role;
  pengguna: { nama: string; peran: string; opd: string | null; punyaSandi: boolean };
  jejak: { identitas: string; waktuAwal: string } | null;
  children: ReactNode;
}) {
  const ciut = useSyncExternalStore(langganan, baca, dariServer);

  function toggle() {
    try {
      localStorage.setItem(KUNCI, ciut ? "0" : "1");
    } catch {
      // localStorage tidak tersedia (mode privat) — abaikan, tampilan tetap berubah
    }
    window.dispatchEvent(new Event(EVENT));
  }

  return (
    <div className="min-h-screen">
      <Sidebar role={role} pengguna={pengguna} ciut={ciut} onToggle={toggle} />
      <div className={`transition-[padding] duration-200 ${ciut ? "lg:pl-[4.5rem]" : "lg:pl-64"}`}>
        <main className="mx-auto max-w-[1440px] px-6 py-6">{children}</main>
      </div>
      {jejak && <Watermark identitas={jejak.identitas} waktuAwal={jejak.waktuAwal} sidebar={ciut ? "ciut" : "lebar"} />}
    </div>
  );
}
