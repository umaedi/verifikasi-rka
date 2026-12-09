// Jejak pembuka halaman/berkas berisi angka anggaran: nama, NIP, dan waktu WIB.
// Dipakai di server (layout, halaman cetak, ekspor Excel) dan di client (komponen Watermark),
// jadi modul ini tidak boleh mengimpor kode khusus server.

/** Tanda air layar & cetakan; matikan dengan TANDA_AIR=off (dibaca di server saat permintaan, tanpa build ulang). */
export function tandaAirAktif(): boolean {
  return process.env.TANDA_AIR !== "off";
}

type PenggunaJejak = { id: string; nama: string; nip: string | null };

/** "NAMA · NIP 1980…"; akun tanpa NIP (SSO/dev) memakai potongan ID akun. */
export function identitasJejak(u: PenggunaJejak): string {
  return `${u.nama} · ${u.nip ? `NIP ${u.nip}` : `ID ${u.id.slice(0, 8)}`}`;
}

const FORMAT_WAKTU = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit", month: "2-digit", year: "numeric",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** "09/12/2026 13:05 WIB", tidak bergantung zona waktu server maupun perangkat. */
export function waktuJejak(d: Date = new Date()): string {
  const p = Object.fromEntries(FORMAT_WAKTU.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute} WIB`;
}
