-- AlterTable
ALTER TABLE "pegawai" ADD COLUMN     "siaptuba_user_id" TEXT;

-- CreateTable
CREATE TABLE "pra_rka_tanda_tangan" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pra_rka_id" UUID NOT NULL,
    "riwayat_id" UUID NOT NULL,
    "tahap" TEXT NOT NULL,
    "versi" INTEGER NOT NULL,
    "nama" TEXT NOT NULL,
    "nip" TEXT,
    "jabatan" TEXT,
    "gambar" BYTEA NOT NULL,
    "gambar_sha256" TEXT NOT NULL,
    "snapshot_sha256" TEXT NOT NULL,
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pra_rka_tanda_tangan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pra_rka_tanda_tangan_riwayat_id_key" ON "pra_rka_tanda_tangan"("riwayat_id");

-- CreateIndex
CREATE INDEX "pra_rka_tanda_tangan_pra_rka_id_versi_idx" ON "pra_rka_tanda_tangan"("pra_rka_id", "versi");

-- CreateIndex
CREATE INDEX "pegawai_siaptuba_user_id_idx" ON "pegawai"("siaptuba_user_id");

-- AddForeignKey
ALTER TABLE "pra_rka_tanda_tangan" ADD CONSTRAINT "pra_rka_tanda_tangan_pra_rka_id_fkey" FOREIGN KEY ("pra_rka_id") REFERENCES "pra_rka"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pra_rka_tanda_tangan" ADD CONSTRAINT "pra_rka_tanda_tangan_riwayat_id_fkey" FOREIGN KEY ("riwayat_id") REFERENCES "pra_rka_riwayat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pra_rka_tanda_tangan" ADD CONSTRAINT "pra_rka_tanda_tangan_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

