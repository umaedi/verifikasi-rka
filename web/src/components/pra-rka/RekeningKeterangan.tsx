import { TriangleAlert } from "lucide-react";
import type { RekeningPilihan } from "@/app/api/master/rekening/route";

/** "BELANJA MODAL" -> "Modal"; dipakai sebagai label singkat kelompok belanja. */
function singkat(uraian: string) {
  const t = uraian.replace(/^belanja\s+/i, "").toLowerCase();
  return t.replace(/\b\w/g, (h) => h.toUpperCase());
}

const NON_KAPITALISASI = /tidak memenuhi kriteria kapitalisasi/i;

/** Judul kelompok hasil pencarian: rincian objek, dengan penanda kelompok (Operasi/Modal/...). */
export function RekeningGrup({ r }: { r: RekeningPilihan }) {
  const modal = r.jalur[0]?.kode === "5.2";
  return (
    <span className="flex items-baseline gap-2">
      <span className={`shrink-0 rounded px-1.5 py-px text-[0.65rem] uppercase tracking-wide ${modal ? "bg-info-soft text-info-ink" : "bg-secondary-soft text-heading"}`}>
        {singkat(r.jalur[0]?.uraian || r.jalur[0]?.kode || "")}
      </span>
      <span className="font-mono font-normal text-muted">{r.grup.kode}</span>
      <span className="min-w-0 truncate">{r.grup.uraian}</span>
    </span>
  );
}

/** Panel keterangan Kepmendagri untuk kode rekening yang sedang disorot. */
export function RekeningKeterangan({ r }: { r: RekeningPilihan }) {
  const jalur = [...r.jalur, r.grup].filter((j) => j.uraian);
  return (
    <div className="space-y-3">
      <div>
        <p className="font-mono text-xs text-muted">{r.kode}</p>
        <p className="font-semibold text-heading">{r.uraian}</p>
      </div>
      <div>
        <p className="label">Keterangan Kepmendagri</p>
        <p className="text-body">{r.keterangan || <span className="text-muted">Tidak ada keterangan pada lampiran Kepmendagri.</span>}</p>
      </div>
      {NON_KAPITALISASI.test(r.grup.uraian) && (
        <p className="flex gap-2 rounded bg-warning-soft px-3 py-2 text-xs text-warning-ink">
          <TriangleAlert size={14} className="mt-0.5 shrink-0" />
          <span>Kode ini untuk aset yang <b>tidak memenuhi kriteria kapitalisasi</b>. Aset yang memenuhi kriteria kapitalisasi
            dianggarkan pada <b>Belanja Modal (5.2)</b>.</span>
        </p>
      )}
      <div>
        <p className="label">Letak dalam klasifikasi</p>
        <ol className="space-y-0.5 text-xs">
          {jalur.map((j, i) => (
            <li key={j.kode} style={{ paddingLeft: `${i * 0.75}rem` }}>
              <span className="font-mono text-muted">{j.kode}</span> <span className="text-heading">{j.uraian}</span>
            </li>
          ))}
        </ol>
      </div>
      {r.kelompokKeterangan && (
        <p className="text-xs text-muted"><b className="text-heading">{singkat(r.jalur[0].uraian)}:</b> {r.kelompokKeterangan}</p>
      )}
    </div>
  );
}
