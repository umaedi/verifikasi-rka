"use client";

import { ExternalLink, X } from "lucide-react";

export function PdfModal({ url, halaman, judul, onClose }: {
  url: string;
  halaman: number | null;
  judul: string;
  onClose: () => void;
}) {
  const src = halaman ? `${url}#page=${halaman}` : url;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="card flex h-[88vh] w-full max-w-5xl flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h3 className="font-semibold">
            {judul}
            {halaman ? <span className="ml-2 text-muted">· halaman {halaman}</span> : null}
          </h3>
          <div className="flex gap-2">
            <a href={src} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
              <ExternalLink size={14} /> Tab baru
            </a>
            <button onClick={onClose} className="btn btn-outline btn-sm"><X size={14} /></button>
          </div>
        </div>
        {/* key memaksa iframe memuat ulang agar lompat ke halaman yang dipilih */}
        <iframe key={src} src={src} className="w-full flex-1 rounded-b-lg" title={judul} />
      </div>
    </div>
  );
}
