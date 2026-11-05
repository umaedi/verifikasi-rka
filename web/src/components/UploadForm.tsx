"use client";

import { FileText, Loader2, UploadCloud } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function UploadForm({ hariIni, tahun }: { hariIni: string; tahun: number }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [kirim, setKirim] = useState(false);
  const [error, setError] = useState<{ message: string; documentId?: string } | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) {
      setError({ message: "Pilih berkas PDF terlebih dahulu." });
      return;
    }
    setKirim(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    fd.set("file", file);
    const res = await fetch("/api/dokumen", { method: "POST", body: fd });
    const body = await res.json().catch(() => ({ message: `Server mengembalikan HTTP ${res.status}.` }));
    if (!res.ok) {
      setError(body);
      setKirim(false);
      return;
    }
    router.push(`/dokumen/${body.documentId}`);
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <label
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files[0];
          if (f) setFile(f);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition ${
          drag ? "border-primary bg-primary-soft" : "border-line hover:border-primary"
        }`}
      >
        <input type="file" accept="application/pdf" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        {file ? (
          <>
            <FileText size={40} className="mb-2 text-primary" />
            <p className="font-semibold text-heading">{file.name}</p>
            <p className="text-xs text-muted">{(file.size / 1024).toFixed(0)} KB · klik untuk mengganti</p>
          </>
        ) : (
          <>
            <UploadCloud size={40} className="mb-2 text-muted" />
            <p className="font-semibold text-heading">Seret PDF ke sini atau klik untuk memilih</p>
            <p className="text-xs text-muted">PDF digital hasil cetak SIPD, maksimal 25 MB</p>
          </>
        )}
      </label>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="jenis">Jenis dokumen</label>
          <select id="jenis" name="jenis" className="input" defaultValue="DPA">
            <option value="DPA">DPA / Perubahan DPA / DPPA</option>
            <option value="RKA">RKA-SKPD (murni / perubahan)</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="tahunAnggaran">Tahun anggaran</label>
          <input id="tahunAnggaran" name="tahunAnggaran" type="number" className="input" defaultValue={tahun} min={2020} max={2100} />
        </div>
        <div>
          <label className="label" htmlFor="tanggalAcuan">Tanggal acuan master</label>
          <input id="tanggalAcuan" name="tanggalAcuan" type="date" className="input" defaultValue={hariIni} />
        </div>
      </div>
      <p className="text-xs text-muted">
        Jenis dokumen menentukan cara sistem membaca tabel berkas, jadi pastikan sesuai dengan berkas yang diunggah.
        Tanggal acuan menentukan status kode yang dipakai: kode yang sudah dinonaktifkan per tanggal ini dilaporkan sebagai temuan.
        Biasanya diisi tanggal verifikasi (hari ini).
      </p>

      {error && (
        <div className="rounded-md bg-danger-soft px-4 py-3 text-danger-ink">
          {error.message}{" "}
          {error.documentId && (
            <Link href={`/dokumen/${error.documentId}`} className="font-semibold underline">Lihat hasilnya</Link>
          )}
        </div>
      )}

      <button className="btn btn-primary" disabled={kirim}>
        {kirim ? <Loader2 size={16} className="animate-spin" /> : <UploadCloud size={16} />}
        {kirim ? "Mengunggah…" : "Unggah & verifikasi"}
      </button>
    </form>
  );
}
