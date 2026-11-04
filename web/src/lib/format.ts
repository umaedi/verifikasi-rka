export function rupiah(v: number | bigint | null | undefined): string {
  if (v === null || v === undefined) return "-";
  return "Rp" + new Intl.NumberFormat("id-ID").format(v);
}

export function tanggal(d: Date | string | null | undefined): string {
  if (!d) return "-";
  const x = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" }).format(x);
}

export function waktu(d: Date | string | null | undefined): string {
  if (!d) return "-";
  const x = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(x);
}

export const SEVERITY_LABEL = { E: "Error", W: "Warning", I: "Info" } as const;

export const STATUS_DOKUMEN: Record<string, { label: string; tone: "secondary" | "info" | "success" | "warning" | "danger" | "primary" }> = {
  DRAFT: { label: "Antre", tone: "secondary" },
  EXTRACTING: { label: "Diproses", tone: "info" },
  EXTRACTED: { label: "Diproses", tone: "info" },
  EXTRACTED_NEEDS_REVIEW: { label: "Dokumen scan", tone: "warning" },
  VALIDATED: { label: "Selesai diverifikasi", tone: "primary" },
  REVIEWED: { label: "Selesai direview", tone: "success" },
  FINAL: { label: "Final", tone: "success" },
  FAILED: { label: "Gagal", tone: "danger" },
};

export const STATUS_TEMUAN = {
  OPEN: "Belum ditinjau",
  ACCEPT: "Temuan valid",
  OVERRIDE: "Diabaikan",
  FALSE_POSITIVE: "Salah deteksi",
} as const;
