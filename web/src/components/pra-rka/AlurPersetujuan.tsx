import { Check, Circle, Undo2 } from "lucide-react";
import type { PraRkaStatus } from "@/generated/prisma/enums";

const LANGKAH = [
  { kode: "DRAFT", label: "Disusun bidang" },
  { kode: "DIAJUKAN_KABID", label: "Disetujui Kepala Bidang" },
  { kode: "DIAJUKAN_KADIS", label: "Disetujui Kepala SKPD" },
  { kode: "DIAJUKAN_BAPPERIDA", label: "Diperiksa BAPPERIDA" },
  { kode: "DIAJUKAN_BPKAD", label: "Diperiksa BPKAD" },
  { kode: "DISETUJUI", label: "Disetujui" },
  { kode: "SIPD", label: "Diinput ke SIPD" },
] as const;

const OLEH: Partial<Record<PraRkaStatus, string>> = {
  DIAJUKAN_KABID: "Kepala Bidang", DIAJUKAN_KADIS: "Kepala SKPD", DIAJUKAN_BAPPERIDA: "BAPPERIDA", DIAJUKAN_BPKAD: "BPKAD",
};

/** Posisi PRA-RKA dalam alur bidang -> Kepala Bidang -> Kepala SKPD -> BAPPERIDA -> BPKAD -> SIPD (D44). */
export function AlurPersetujuan({ status, tahapRevisi }: { status: PraRkaStatus; tahapRevisi: PraRkaStatus | null }) {
  const posisi = status === "REVISI" ? 0 : LANGKAH.findIndex((l) => l.kode === status);
  return (
    <ol className="grid gap-3 sm:grid-cols-4 xl:grid-cols-7">
      {LANGKAH.map((l, i) => {
        const selesai = i < posisi || (status === "DISETUJUI" && i === posisi);
        const kini = i === posisi && status !== "DISETUJUI";
        return (
          <li key={l.kode} className="relative">
            {i < LANGKAH.length - 1 && <span className={`absolute top-4 left-10 hidden h-0.5 w-[calc(100%-2.5rem)] xl:block ${selesai ? "bg-primary" : "bg-line"}`} />}
            <span className={`relative z-[1] flex h-8 w-8 items-center justify-center rounded-full ${
              selesai ? "bg-primary text-white" : kini ? (status === "REVISI" ? "bg-danger text-white" : "bg-primary-soft text-primary ring-2 ring-primary") : "bg-secondary-soft text-muted"}`}>
              {selesai ? <Check size={16} /> : kini && status === "REVISI" ? <Undo2 size={15} /> : <Circle size={10} />}
            </span>
            <p className="mt-2 font-semibold text-heading">{l.label}</p>
            {kini && status === "REVISI" && (
              <p className="text-xs text-danger-ink">Dikembalikan {tahapRevisi ? OLEH[tahapRevisi] ?? "pemeriksa" : "pemeriksa"} untuk diperbaiki; diajukan ulang melalui Kepala Bidang</p>
            )}
            {kini && status !== "REVISI" && <p className="text-xs text-primary">{l.kode === "DRAFT" ? "Sedang disusun" : "Tahap saat ini"}</p>}
            {l.kode === "SIPD" && <p className="text-xs text-muted">Unggah cetakan SIPD untuk pencocokan</p>}
          </li>
        );
      })}
    </ol>
  );
}
