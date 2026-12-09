"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Hapus PRA-RKA Draft dari daftar (D52). Kepala SKPD wajib menulis alasan karena bidang diberi tahu. */
export function TombolHapusPraRka({ id, nama, perluAlasan }: { id: string; nama: string; perluAlasan: boolean }) {
  const router = useRouter();
  const [sibuk, setSibuk] = useState(false);

  async function hapus() {
    let alasan: string | null = null;
    if (perluAlasan) {
      alasan = window.prompt(`Hapus draft PRA-RKA "${nama}"? Bidang penyusun akan diberi tahu. Tuliskan alasannya:`);
      if (alasan == null) return;
    } else if (!window.confirm(`Hapus draft PRA-RKA "${nama}"? Draft yang dihapus tidak dapat dikembalikan.`)) {
      return;
    }
    setSibuk(true);
    try {
      const r = await fetch(`/api/pra-rka/${id}`, {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ alasan: alasan ?? undefined }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        window.alert(d.message || "PRA-RKA gagal dihapus.");
        return;
      }
      router.refresh();
    } finally {
      setSibuk(false);
    }
  }

  return (
    <button type="button" onClick={hapus} disabled={sibuk} title="Hapus draft PRA-RKA"
      className="btn btn-outline btn-sm !px-2 hover:!border-danger hover:!text-danger-ink">
      {sibuk ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
      <span className="text-xs">Hapus</span>
    </button>
  );
}
