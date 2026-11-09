// Nama tahap persetujuan (kolom tahap pada tanda tangan & catatan) -> label tampilan.
// Tanpa "server-only": dipakai juga komponen browser.
export const LABEL_TAHAP: Record<string, string> = {
  SKPD: "Kepala SKPD", // tanda tangan pengajuan alur lama (sebelum D44)
  KEPALA_BIDANG: "Kepala Bidang",
  KEPALA_SKPD: "Kepala SKPD",
  BAPPERIDA: "BAPPERIDA",
  BPKAD: "BPKAD",
};

export const labelTahap = (t: string) => LABEL_TAHAP[t] ?? t;
