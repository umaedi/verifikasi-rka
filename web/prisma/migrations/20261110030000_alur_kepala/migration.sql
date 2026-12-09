-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "pra_rka_status" ADD VALUE 'DIAJUKAN_KABID';
ALTER TYPE "pra_rka_status" ADD VALUE 'DIAJUKAN_KADIS';

-- AlterTable
ALTER TABLE "pra_rka" ADD COLUMN     "sampai_pemeriksa_at" TIMESTAMPTZ;


-- PRA-RKA yang sudah pernah diajukan (alur lama langsung ke BAPPERIDA) tetap terlihat oleh pemeriksa
UPDATE "pra_rka" SET "sampai_pemeriksa_at" = COALESCE("diajukan_at", "updated_at") WHERE "versi" > 0;
