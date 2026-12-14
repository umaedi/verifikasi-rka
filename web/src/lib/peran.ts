import type { Role } from "@/generated/prisma/enums";

export const PERAN_LABEL: Record<Role, string> = {
  admin: "Admin",
  operator_skpd: "Operator SKPD",
  kepala_bidang: "Kepala Bidang",
  kepala_skpd: "Kepala SKPD",
  verifikator_bapperida: "Verifikator BAPPERIDA",
  verifikator_bpkad: "Verifikator BPKAD",
  none: "Belum ada akses",
};

/** Kelompok peran untuk pembatasan akses halaman & API. */
export const AKSES = {
  semua: ["admin", "operator_skpd", "kepala_bidang", "kepala_skpd", "verifikator_bapperida", "verifikator_bpkad"],
  // verifikasi PDF cetakan SIPD (fitur Fase A) milik BPKAD
  verifikasiPdf: ["admin", "verifikator_bpkad"],
  pemeriksa: ["admin", "verifikator_bapperida", "verifikator_bpkad"],
} as const satisfies Record<string, readonly Role[]>;

/** Peran akun yang boleh dibuat/diubah Kepala SKPD di SKPD-nya (D54); peran lain hanya oleh admin. */
export const PERAN_KEPALA_SKPD: readonly Role[] = ["operator_skpd", "kepala_bidang"];

/** Lingkup organisasi yang wajib diisi per peran (dipakai form pengguna & validasi server). */
export const LINGKUP_PERAN: Record<Role, "bidang" | "skpd" | "tidak"> = {
  operator_skpd: "bidang",
  kepala_bidang: "bidang",
  kepala_skpd: "skpd",
  verifikator_bapperida: "tidak",
  verifikator_bpkad: "tidak",
  admin: "tidak",
  none: "tidak",
};

export const TONE_PERAN: Record<Role, "primary" | "success" | "info" | "warning" | "secondary"> = {
  admin: "primary", operator_skpd: "info", kepala_bidang: "info", kepala_skpd: "primary",
  verifikator_bapperida: "warning", verifikator_bpkad: "success", none: "secondary",
};
