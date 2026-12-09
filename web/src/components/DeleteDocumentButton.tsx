"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function DeleteDocumentButton({ documentId, fileName }: { documentId: string; fileName: string }) {
  const router = useRouter();
  const [hapus, setHapus] = useState(false);

  async function onClick() {
    if (!window.confirm(`Hapus "${fileName}" beserta seluruh temuan dan tinjauannya? Tindakan ini tidak dapat dibatalkan.`)) return;
    setHapus(true);
    const res = await fetch(`/api/dokumen/${documentId}`, { method: "DELETE" });
    if (!res.ok) {
      setHapus(false);
      window.alert((await res.json().catch(() => ({ message: `HTTP ${res.status}` }))).message);
      return;
    }
    router.push("/verifikasi");
    router.refresh();
  }

  return (
    <button onClick={onClick} disabled={hapus} className="btn btn-outline hover:!border-danger hover:!text-danger-ink">
      {hapus ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Hapus
    </button>
  );
}
