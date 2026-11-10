-- DropForeignKey
ALTER TABLE "pagu_bidang" DROP CONSTRAINT "pagu_bidang_bidang_id_fkey";

-- DropForeignKey
ALTER TABLE "pagu_bidang" DROP CONSTRAINT "pagu_bidang_diubah_oleh_fkey";

-- DropTable
DROP TABLE "pagu_bidang";

