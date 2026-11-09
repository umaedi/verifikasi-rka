import { Check, Circle, Undo2 } from "lucide-react";
import type { PraRkaStatus } from "@/generated/prisma/enums";

const LANGKAH = [
  { kode: "DRAFT", label: "Disusun SKPD" },
  { kode: "DIAJUKAN_BAPPERIDA", label: "Diperiksa BAPPERIDA" },
  { kode: "DIAJUKAN_BPKAD", label: "Diperiksa BPKAD" },
  { kode: "DISETUJUI", label: "Disetujui" },
  { kode: "SIPD", label: "Diinput ke SIPD" },
] as const;

/** Posisi PRA-RKA dalam alur SKPD -> BAPPERIDA -> BPKAD -> SIPD. */
export function AlurPersetujuan({ status, tahapRevisi }: { status: PraRkaStatus; tahapRevisi: PraRkaStatus | null }) {
  const posisi = status === "REVISI" ? 0 : LANGKAH.findIndex((l) => l.kode === status);
  return (
    <ol className="grid gap-3 sm:grid-cols-5">
      {LANGKAH.map((l, i) => {
        const selesai = i < posisi || (status === "DISETUJUI" && i === posisi);
        const kini = i === posisi && status !== "DISETUJUI";
        return (
          <li key={l.kode} className="relative">
            {i < LANGKAH.length - 1 && <span className={`absolute top-4 left-10 hidden h-0.5 w-[calc(100%-2.5rem)] sm:block ${selesai ? "bg-primary" : "bg-line"}`} />}
            <span className={`relative z-[1] flex h-8 w-8 items-center justify-center rounded-full ${
              selesai ? "bg-primary text-white" : kini ? (status === "REVISI" ? "bg-danger text-white" : "bg-primary-soft text-primary ring-2 ring-primary") : "bg-secondary-soft text-muted"}`}>
              {selesai ? <Check size={16} /> : kini && status === "REVISI" ? <Undo2 size={15} /> : <Circle size={10} />}
            </span>
            <p className="mt-2 font-semibold text-heading">{l.label}</p>
            {kini && status === "REVISI" && (
              <p className="text-xs text-danger-ink">Dikembalikan {tahapRevisi === "DIAJUKAN_BPKAD" ? "BPKAD" : "BAPPERIDA"} untuk diperbaiki</p>
            )}
            {kini && status !== "REVISI" && <p className="text-xs text-primary">Tahap saat ini</p>}
            {l.kode === "SIPD" && <p className="text-xs text-muted">Pencocokan otomatis menyusul</p>}
          </li>
        );
      })}
    </ol>
  );
}
