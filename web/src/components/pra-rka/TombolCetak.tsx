"use client";

import { Printer } from "lucide-react";

export function TombolCetak() {
  return (
    <button onClick={() => window.print()} className="btn btn-primary">
      <Printer size={16} /> Cetak / simpan PDF
    </button>
  );
}
