import Link from "next/link";
import { Badge, Empty } from "@/components/ui";
import type { PraRkaStatus } from "@/generated/prisma/enums";
import { rupiah, waktu } from "@/lib/format";
import { STATUS_PRA_RKA } from "@/lib/praRka";
import { TombolHapusPraRka } from "./TombolHapusPraRka";

export type BarisPraRka = {
  id: string; status: PraRkaStatus; subKegiatanKode: string; hierarki: unknown; totalAnggaran: bigint;
  versi: number; updatedAt: Date; skpd: { nama: string }; bidang?: { nama: string } | null;
};

/** `hapus`: baris yang boleh dihapus pengguna ini (hanya Draft, D52) dan apakah alasan wajib (Kepala SKPD). */
export function TabelPraRka({ rows, kosong, hapus }: { rows: BarisPraRka[]; kosong: string; hapus?: { ids: string[]; perluAlasan: boolean } }) {
  if (!rows.length) return <Empty>{kosong}</Empty>;
  return (
    <table className="tbl">
      <thead><tr><th>Sub kegiatan</th><th>SKPD</th><th>Status</th><th className="text-right">Total anggaran</th><th>Diperbarui</th>{hapus && <th className="w-24" />}</tr></thead>
      <tbody>
        {rows.map((r) => {
          const sk = (r.hierarki as { label: string; uraian: string }[]).find((h) => h.label === "Sub Kegiatan");
          const st = STATUS_PRA_RKA[r.status];
          return (
            <tr key={r.id}>
              <td className="min-w-[280px]">
                <Link href={`/pra-rka/${r.id}`} className="font-semibold text-primary hover:underline">{sk?.uraian ?? r.subKegiatanKode}</Link>
                <p className="font-mono text-xs text-muted">{r.subKegiatanKode}</p>
              </td>
              <td className="text-sm">{r.skpd.nama}{r.bidang && <p className="text-xs text-muted">{r.bidang.nama}</p>}</td>
              <td><Badge tone={st.tone}>{st.label}</Badge>{r.versi > 0 && <span className="ml-1 text-xs text-muted">v{r.versi}</span>}</td>
              <td className="text-right font-semibold text-heading">{rupiah(r.totalAnggaran)}</td>
              <td className="text-xs whitespace-nowrap text-muted">{waktu(r.updatedAt)}</td>
              {hapus && (
                <td className="text-right">
                  {hapus.ids.includes(r.id) && <TombolHapusPraRka id={r.id} nama={sk?.uraian ?? r.subKegiatanKode} perluAlasan={hapus.perluAlasan} />}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
