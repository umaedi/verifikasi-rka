"use client";

import { Check, Circle, Loader2, RotateCcw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Step } from "@/lib/progress";

const SEDANG = ["DRAFT", "EXTRACTING", "EXTRACTED"];

function durasi(s: Step) {
  if (!s.mulai || !s.selesai) return null;
  const ms = new Date(s.selesai).getTime() - new Date(s.mulai).getTime();
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} dtk`;
}

export function ProgressStepper({ documentId, status: status0, progress: progress0, error: error0 }: {
  documentId: string;
  status: string;
  progress: Step[];
  error: string | null;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(status0);
  const [progress, setProgress] = useState(progress0);
  const [error, setError] = useState(error0);
  const [ulang, setUlang] = useState(false);

  useEffect(() => {
    if (!SEDANG.includes(status)) return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/dokumen/${documentId}`, { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      setProgress(d.progress);
      setError(d.errorMessage);
      if (d.status !== status) {
        setStatus(d.status);
        if (!SEDANG.includes(d.status)) router.refresh();
      }
    }, 1200);
    return () => clearInterval(t);
  }, [documentId, status, router]);

  async function prosesUlang() {
    setUlang(true);
    const res = await fetch(`/api/dokumen/${documentId}/ulang`, { method: "POST" });
    setUlang(false);
    if (res.ok) {
      setStatus("DRAFT");
      router.refresh();
    } else {
      setError((await res.json()).message);
    }
  }

  const antre = status === "DRAFT" && progress.every((s) => s.kode === "unggah" || s.status === "pending");

  return (
    <div>
      <ol className="grid gap-4 md:grid-cols-5">
        {progress.map((s, i) => (
          <li key={s.kode} className="relative">
            {i < progress.length - 1 && (
              <span className={`absolute top-4 left-10 hidden h-0.5 w-[calc(100%-2.5rem)] md:block ${s.status === "done" ? "bg-primary" : "bg-line"}`} />
            )}
            <div className="flex items-center gap-2">
              <span
                className={`relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                  {
                    done: "bg-primary text-white",
                    running: "bg-primary text-white",
                    failed: "bg-danger text-white",
                    pending: "bg-secondary-soft text-muted",
                  }[s.status]
                }`}
              >
                {s.status === "done" && <Check size={16} />}
                {s.status === "running" && <Loader2 size={16} className="animate-spin" />}
                {s.status === "failed" && <X size={16} />}
                {s.status === "pending" && <Circle size={10} />}
              </span>
            </div>
            <p className="mt-2 font-semibold text-heading">{s.label}</p>
            <p className="text-xs text-muted">{s.penjelasan}</p>
            {s.detail && (
              <p className={`mt-1 text-xs font-medium ${s.status === "failed" ? "text-danger-ink" : "text-primary"}`}>
                {s.detail}
              </p>
            )}
            {durasi(s) && <p className="text-[0.7rem] text-muted">{durasi(s)}</p>}
          </li>
        ))}
      </ol>
      {antre && (
        <p className="mt-4 rounded-md bg-info-soft px-4 py-2 text-info-ink">
          Menunggu giliran worker verifikasi… Bila tidak bergerak lebih dari satu menit, pastikan proses worker berjalan.
        </p>
      )}
      {error && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-danger-soft px-4 py-3 text-danger-ink">
          <span>{error}</span>
          {!SEDANG.includes(status) && (
            <button onClick={prosesUlang} className="btn btn-outline btn-sm" disabled={ulang}>
              <RotateCcw size={14} /> Proses ulang
            </button>
          )}
        </div>
      )}
    </div>
  );
}
