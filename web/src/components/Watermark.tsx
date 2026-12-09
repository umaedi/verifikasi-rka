"use client";

import { useSyncExternalStore } from "react";
import { waktuJejak } from "@/lib/watermark";

// Jam diperbarui tiap 20 detik: layout tidak dirender ulang saat pindah halaman,
// sehingga waktu dari server saja akan tertinggal.
function langganan(cb: () => void) {
  const t = setInterval(cb, 20_000);
  return () => clearInterval(t);
}
const bacaWaktu = () => waktuJejak();

const LEBAR = 600;
const TINGGI = 300;

function xml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
}

/** Satu ubin SVG berisi teks diagonal, dipakai sebagai gambar latar (bukan teks DOM). */
function ubin(baris: string[]) {
  const cx = LEBAR / 2;
  const cy = TINGGI / 2 - ((baris.length - 1) * 18) / 2;
  const isi = baris.map((b, i) => `<tspan x="${cx}" y="${cy + i * 18}">${xml(b)}</tspan>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${LEBAR}" height="${TINGGI}">`
    + `<text text-anchor="middle" transform="rotate(-28 ${cx} ${TINGGI / 2})" font-family="Arial, Helvetica, sans-serif" `
    + `font-size="13" font-weight="600" fill="#0f172a" fill-opacity="0.05">${isi}</text></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * Tanda air jejak pembuka halaman: "RAHASIA", nama + NIP, dan waktu, diulang memenuhi layar.
 * Lapisan fixed di atas konten tanpa menangkap klik; ikut tercetak. Penghalang, bukan pengaman:
 * tujuannya agar tangkapan layar atau foto layar dapat ditelusuri ke akun pembukanya.
 */
export function Watermark({ identitas, waktuAwal, sidebar }: {
  identitas: string;
  waktuAwal: string;
  /** lebar sidebar di layar lebar; watermark dimulai di kanannya agar menu tidak tertutup */
  sidebar?: "lebar" | "ciut";
}) {
  const waktu = useSyncExternalStore(langganan, bacaWaktu, () => waktuAwal);
  const gambar = ubin(["RAHASIA", identitas, waktu]);
  return (
    <div
      aria-hidden="true"
      className="watermark"
      data-sidebar={sidebar}
      style={{ backgroundImage: `${gambar}, ${gambar}`, backgroundPosition: `0 0, ${LEBAR / 2}px ${TINGGI / 2}px` }}
    />
  );
}
