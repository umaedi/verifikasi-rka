import type { Role } from "@/generated/prisma/enums";

export const PERAN_LABEL: Record<Role, string> = {
  admin: "Admin",
  operator_skpd: "Operator SKPD",
  verifikator_bapperida: "Verifikator BAPPERIDA",
  verifikator_bpkad: "Verifikator BPKAD",
  none: "Belum ada akses",
};

/** Kelompok peran untuk pembatasan akses halaman & API. */
export const AKSES = {
  semua: ["admin", "operator_skpd", "verifikator_bapperida", "verifikator_bpkad"],
  // verifikasi PDF cetakan SIPD (fitur Fase A) milik BPKAD
  verifikasiPdf: ["admin", "verifikator_bpkad"],
  pemeriksa: ["admin", "verifikator_bapperida", "verifikator_bpkad"],
} as const satisfies Record<string, readonly Role[]>;
