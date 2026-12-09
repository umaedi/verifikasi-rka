import { UploadForm } from "@/components/UploadForm";
import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { AKSES } from "@/lib/peran";
import { LANGKAH } from "@/lib/progress";

export const metadata = { title: "Unggah dokumen" };

export default async function UnggahPage() {
  await requireUser(AKSES.verifikasiPdf);
  const now = new Date();
  const hariIni = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);
  return (
    <>
      <PageHeader
        title="Unggah Dokumen"
        subtitle="Unggah DPPA/RKA-SKPD hasil SIPD; sistem memverifikasinya otomatis dalam hitungan detik."
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <Card title="Dokumen anggaran">
          <UploadForm hariIni={hariIni} tahun={now.getFullYear()} />
        </Card>
        <Card title="Yang terjadi setelah unggah">
          <ol className="space-y-4">
            {LANGKAH.map((l, i) => (
              <li key={l.kode} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">
                  {i + 1}
                </span>
                <div>
                  <p className="font-semibold text-heading">{l.label}</p>
                  <p className="text-xs">{l.penjelasan}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </>
  );
}
