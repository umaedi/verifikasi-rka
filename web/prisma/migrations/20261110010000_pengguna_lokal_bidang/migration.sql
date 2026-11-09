-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "role" ADD VALUE 'kepala_bidang';
ALTER TYPE "role" ADD VALUE 'kepala_skpd';

-- AlterTable
ALTER TABLE "pra_rka" ADD COLUMN     "bidang_id" INTEGER;

-- AlterTable
CREATE SEQUENCE skpd_id_seq;
ALTER TABLE "skpd" ALTER COLUMN "id" SET DEFAULT nextval('skpd_id_seq'),
ALTER COLUMN "sinkron_at" SET DEFAULT CURRENT_TIMESTAMP;
ALTER SEQUENCE skpd_id_seq OWNED BY "skpd"."id";
-- SKPD lama memakai id bpkad_skpds; SKPD baru (dibuat admin) melanjutkan setelah id terbesar
SELECT setval('skpd_id_seq', COALESCE((SELECT max(id) FROM "skpd"), 0) + 1, false);

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "aktif" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "bidang_id" INTEGER,
ADD COLUMN     "gagal_masuk" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "jabatan" TEXT,
ADD COLUMN     "nip" TEXT,
ADD COLUMN     "password_hash" TEXT,
ADD COLUMN     "sandi_diubah_at" TIMESTAMPTZ,
ADD COLUMN     "terkunci_sampai" TIMESTAMPTZ,
ADD COLUMN     "wajib_ganti_sandi" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "bidang" (
    "id" SERIAL NOT NULL,
    "skpd_id" INTEGER NOT NULL,
    "nama" TEXT NOT NULL,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "urutan" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bidang_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bidang_skpd_id_nama_key" ON "bidang"("skpd_id", "nama");

-- CreateIndex
CREATE INDEX "pra_rka_bidang_id_idx" ON "pra_rka"("bidang_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_nip_key" ON "users"("nip");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_bidang_id_fkey" FOREIGN KEY ("bidang_id") REFERENCES "bidang"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bidang" ADD CONSTRAINT "bidang_skpd_id_fkey" FOREIGN KEY ("skpd_id") REFERENCES "skpd"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pra_rka" ADD CONSTRAINT "pra_rka_bidang_id_fkey" FOREIGN KEY ("bidang_id") REFERENCES "bidang"("id") ON DELETE SET NULL ON UPDATE CASCADE;

