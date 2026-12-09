import "server-only";
import type ExcelJS from "exceljs";
import { identitasJejak, waktuJejak } from "./watermark";

/**
 * Tandai berkas Excel dengan identitas pengunduh (padanan tanda air di layar): properti berkas
 * dan header/footer setiap sheet (tampil saat dicetak). Panggil setelah semua sheet dibuat.
 * Mengembalikan teks jejak untuk ditulis juga sebagai baris yang terlihat.
 */
export function tandaiPengunduh(wb: ExcelJS.Workbook, user: { id: string; nama: string; nip: string | null }): string {
  const jejak = `RAHASIA — diunduh oleh ${identitasJejak(user)} pada ${waktuJejak()}`;
  wb.lastModifiedBy = identitasJejak(user);
  wb.subject = "RAHASIA";
  wb.description = jejak;
  wb.keywords = "rahasia";
  // "&" adalah kode kendali header/footer Excel; "&&" mencetak "&" apa adanya
  const hf = jejak.replace(/&/g, "&&");
  for (const ws of wb.worksheets) {
    ws.headerFooter.oddHeader = `&L&8&B RAHASIA&R&8${hf}`;
    ws.headerFooter.oddFooter = `&L&8${hf}&R&8Halaman &P dari &N`;
  }
  return jejak;
}
