"use client";

import { Eraser } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type TandaTangan = { png: string; titik: number };

const MIN_TITIK = 15; // sama dengan validasi server (lib/tandaTangan.ts)

/**
 * Kotak tanda tangan goresan (mouse, sentuh, pena). Mengirim PNG latar
 * transparan lewat onChange setiap goresan selesai; null bila dikosongkan
 * atau goresan terlalu pendek.
 */
export function SignaturePad({ onChange, disabled, tinggi = 160 }: {
  onChange: (t: TandaTangan | null) => void;
  disabled?: boolean;
  tinggi?: number;
}) {
  const kanvas = useRef<HTMLCanvasElement>(null);
  const titik = useRef(0);
  const terakhir = useRef<{ x: number; y: number } | null>(null);
  const [kosong, setKosong] = useState(true);

  // ukuran piksel mengikuti lebar tampilan & devicePixelRatio agar goresan tajam
  useEffect(() => {
    const c = kanvas.current!;
    const atur = () => {
      const r = c.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      if (c.width === Math.round(r.width * dpr)) return;
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      const ctx = c.getContext("2d")!;
      ctx.scale(dpr, dpr);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0f2a4a";
      ctx.lineWidth = 2.2;
      // ukuran berubah = isi kanvas hilang
      titik.current = 0;
      setKosong(true);
      onChange(null);
    };
    atur();
    const ro = new ResizeObserver(atur);
    ro.observe(c);
    return () => ro.disconnect();
  }, [onChange]);

  const posisi = (e: React.PointerEvent) => {
    const r = kanvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function mulai(e: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = posisi(e);
    terakhir.current = p;
    const ctx = e.currentTarget.getContext("2d")!;
    ctx.beginPath();
    ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
    titik.current++;
  }

  function gerak(e: React.PointerEvent<HTMLCanvasElement>) {
    const a = terakhir.current;
    if (!a) return;
    const ctx = e.currentTarget.getContext("2d")!;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    const r = e.currentTarget.getBoundingClientRect();
    let prev = a;
    for (const ev of events) {
      const p = { x: ev.clientX - r.left, y: ev.clientY - r.top };
      const mid = { x: (prev.x + p.x) / 2, y: (prev.y + p.y) / 2 };
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.quadraticCurveTo(prev.x, prev.y, mid.x, mid.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      prev = p;
      titik.current++;
    }
    terakhir.current = prev;
  }

  function selesai() {
    if (!terakhir.current) return;
    terakhir.current = null;
    setKosong(false);
    onChange(titik.current >= MIN_TITIK ? { png: kanvas.current!.toDataURL("image/png"), titik: titik.current } : null);
  }

  function hapus() {
    const c = kanvas.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    titik.current = 0;
    setKosong(true);
    onChange(null);
  }

  return (
    <div>
      <div className="relative rounded-md border border-dashed border-line bg-white">
        <canvas
          ref={kanvas}
          style={{ height: tinggi, touchAction: "none" }}
          className={`block w-full ${disabled ? "cursor-not-allowed opacity-50" : "cursor-crosshair"}`}
          onPointerDown={mulai}
          onPointerMove={gerak}
          onPointerUp={selesai}
          onPointerCancel={selesai}
          aria-label="Kotak tanda tangan"
        />
        {kosong && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-muted">
            Tanda tangan di sini
          </span>
        )}
        <span className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-line" />
      </div>
      <div className="mt-1 flex justify-end">
        <button type="button" onClick={hapus} disabled={disabled || kosong} className="inline-flex items-center gap-1 text-xs text-muted hover:text-danger-ink disabled:opacity-40">
          <Eraser size={13} /> Ulangi
        </button>
      </div>
    </div>
  );
}
