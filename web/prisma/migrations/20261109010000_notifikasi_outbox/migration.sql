-- CreateEnum
CREATE TYPE "notifikasi_status" AS ENUM ('ANTRE', 'TERKIRIM', 'GAGAL', 'DILEWATI');

-- CreateTable
CREATE TABLE "notifikasi_outbox" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "event" TEXT NOT NULL,
    "pra_rka_id" UUID,
    "judul" TEXT NOT NULL,
    "isi" TEXT NOT NULL,
    "url" TEXT,
    "penerima" JSONB NOT NULL,
    "data" JSONB,
    "status" "notifikasi_status" NOT NULL DEFAULT 'ANTRE',
    "percobaan" INTEGER NOT NULL DEFAULT 0,
    "berikutnya_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "galat" TEXT,
    "hasil" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "terkirim_at" TIMESTAMPTZ,

    CONSTRAINT "notifikasi_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notifikasi_outbox_status_berikutnya_at_idx" ON "notifikasi_outbox"("status", "berikutnya_at");

-- AddForeignKey
ALTER TABLE "notifikasi_outbox" ADD CONSTRAINT "notifikasi_outbox_pra_rka_id_fkey" FOREIGN KEY ("pra_rka_id") REFERENCES "pra_rka"("id") ON DELETE SET NULL ON UPDATE CASCADE;

