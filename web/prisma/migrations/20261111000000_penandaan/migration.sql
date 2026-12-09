-- CreateTable
CREATE TABLE "master_penandaan" (
    "id" SERIAL NOT NULL,
    "penandaan" TEXT NOT NULL,
    "jenis" TEXT NOT NULL,
    "kode" TEXT NOT NULL,
    "kode_dokumen" TEXT NOT NULL DEFAULT '',
    "keterangan" TEXT NOT NULL DEFAULT '',
    "dokumen" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "master_penandaan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "master_penandaan_jenis_kode_idx" ON "master_penandaan"("jenis", "kode");

-- CreateIndex
CREATE UNIQUE INDEX "master_penandaan_penandaan_jenis_kode_key" ON "master_penandaan"("penandaan", "jenis", "kode");

