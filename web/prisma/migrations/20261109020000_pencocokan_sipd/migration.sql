-- CreateEnum
CREATE TYPE "pencocokan_status" AS ENUM ('ANTRE', 'PROSES', 'SESUAI', 'TIDAK_SESUAI', 'GAGAL');

-- CreateTable
CREATE TABLE "pencocokan_sipd" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pra_rka_id" UUID NOT NULL,
    "versi" INTEGER NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_path" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "file_size" INTEGER NOT NULL,
    "status" "pencocokan_status" NOT NULL DEFAULT 'ANTRE',
    "hasil" JSONB,
    "galat" TEXT,
    "uploaded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "selesai_at" TIMESTAMPTZ,

    CONSTRAINT "pencocokan_sipd_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pencocokan_sipd_pra_rka_id_created_at_idx" ON "pencocokan_sipd"("pra_rka_id", "created_at");

-- CreateIndex
CREATE INDEX "pencocokan_sipd_status_created_at_idx" ON "pencocokan_sipd"("status", "created_at");

-- AddForeignKey
ALTER TABLE "pencocokan_sipd" ADD CONSTRAINT "pencocokan_sipd_pra_rka_id_fkey" FOREIGN KEY ("pra_rka_id") REFERENCES "pra_rka"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pencocokan_sipd" ADD CONSTRAINT "pencocokan_sipd_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

