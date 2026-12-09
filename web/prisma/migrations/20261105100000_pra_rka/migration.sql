-- CreateEnum
CREATE TYPE "pra_rka_status" AS ENUM ('DRAFT', 'DIAJUKAN_BAPPERIDA', 'DIAJUKAN_BPKAD', 'REVISI', 'DISETUJUI');

-- CreateEnum
CREATE TYPE "pracek_status" AS ENUM ('BELUM', 'ANTRE', 'PROSES', 'SELESAI', 'GAGAL');

-- AlterEnum: peran verifikator lama (verifikasi PDF di BPKAD) menjadi verifikator_bpkad;
-- RENAME VALUE mempertahankan peran pengguna yang sudah ada
ALTER TYPE "role" RENAME VALUE 'verifikator' TO 'verifikator_bpkad';
ALTER TYPE "role" ADD VALUE 'operator_skpd' BEFORE 'verifikator_bpkad';
ALTER TYPE "role" ADD VALUE 'verifikator_bapperida' BEFORE 'verifikator_bpkad';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "skpd_id" INTEGER;

-- CreateTable
CREATE TABLE "skpd" (
    "id" INTEGER NOT NULL,
    "opd_id_source" INTEGER,
    "kode" TEXT NOT NULL,
    "kode_dummy" BOOLEAN NOT NULL DEFAULT false,
    "nama" TEXT NOT NULL,
    "singkatan" TEXT,
    "status" TEXT NOT NULL,
    "urutan" INTEGER NOT NULL DEFAULT 0,
    "sinkron_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "skpd_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pegawai" (
    "nip" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "nama_lengkap" TEXT NOT NULL,
    "jabatan" TEXT,
    "pangkat" TEXT,
    "golongan" TEXT,
    "skpd_id" INTEGER,
    "dummy" BOOLEAN NOT NULL DEFAULT false,
    "sinkron_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "pegawai_pkey" PRIMARY KEY ("nip")
);

-- CreateTable
CREATE TABLE "pra_rka" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tahun" INTEGER NOT NULL,
    "skpd_id" INTEGER NOT NULL,
    "sub_kegiatan_kode" TEXT NOT NULL,
    "hierarki" JSONB NOT NULL,
    "sumber_dana_kode" TEXT,
    "lokasi" TEXT,
    "waktu_mulai" INTEGER,
    "waktu_selesai" INTEGER,
    "kelompok_sasaran" TEXT,
    "alokasi_sebelum" BIGINT,
    "alokasi_berikut" BIGINT,
    "capaian_tolok_ukur" TEXT,
    "capaian_target" TEXT,
    "keluaran_tolok_ukur" TEXT NOT NULL,
    "keluaran_satuan" TEXT NOT NULL,
    "keluaran_target" DECIMAL(18,2),
    "hasil_tolok_ukur" TEXT,
    "hasil_target" TEXT,
    "keterangan" TEXT,
    "penandatangan_nip" TEXT,
    "total_anggaran" BIGINT NOT NULL DEFAULT 0,
    "status" "pra_rka_status" NOT NULL DEFAULT 'DRAFT',
    "versi" INTEGER NOT NULL DEFAULT 0,
    "pracek_status" "pracek_status" NOT NULL DEFAULT 'BELUM',
    "pracek" JSONB,
    "pracek_at" TIMESTAMPTZ,
    "dibuat_oleh" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "diajukan_at" TIMESTAMPTZ,

    CONSTRAINT "pra_rka_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pra_rka_rincian" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pra_rka_id" UUID NOT NULL,
    "urutan" INTEGER NOT NULL,
    "rekening_kode" TEXT NOT NULL,
    "kelompok" TEXT,
    "sub_kelompok" TEXT,
    "uraian" TEXT NOT NULL,
    "spesifikasi" TEXT,
    "koefisien" JSONB NOT NULL,
    "volume" DECIMAL(18,4) NOT NULL,
    "satuan" TEXT NOT NULL,
    "harga" BIGINT NOT NULL,
    "ppn_persen" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "jumlah" BIGINT NOT NULL,
    "sumber_dana_kode" TEXT,

    CONSTRAINT "pra_rka_rincian_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pra_rka_riwayat" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pra_rka_id" UUID NOT NULL,
    "aksi" TEXT NOT NULL,
    "dari" "pra_rka_status",
    "ke" "pra_rka_status" NOT NULL,
    "versi" INTEGER NOT NULL,
    "catatan" TEXT,
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pra_rka_riwayat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pra_rka_versi" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pra_rka_id" UUID NOT NULL,
    "versi" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pra_rka_versi_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pra_rka_catatan" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pra_rka_id" UUID NOT NULL,
    "versi" INTEGER NOT NULL,
    "tahap" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "isi" TEXT NOT NULL,
    "selesai" BOOLEAN NOT NULL DEFAULT false,
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pra_rka_catatan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "skpd_opd_id_source_key" ON "skpd"("opd_id_source");

-- CreateIndex
CREATE INDEX "pegawai_skpd_id_idx" ON "pegawai"("skpd_id");

-- CreateIndex
CREATE INDEX "pra_rka_status_idx" ON "pra_rka"("status");

-- CreateIndex
CREATE UNIQUE INDEX "pra_rka_tahun_skpd_id_sub_kegiatan_kode_key" ON "pra_rka"("tahun", "skpd_id", "sub_kegiatan_kode");

-- CreateIndex
CREATE INDEX "pra_rka_rincian_pra_rka_id_urutan_idx" ON "pra_rka_rincian"("pra_rka_id", "urutan");

-- CreateIndex
CREATE INDEX "pra_rka_riwayat_pra_rka_id_created_at_idx" ON "pra_rka_riwayat"("pra_rka_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "pra_rka_versi_pra_rka_id_versi_key" ON "pra_rka_versi"("pra_rka_id", "versi");

-- CreateIndex
CREATE INDEX "pra_rka_catatan_pra_rka_id_versi_idx" ON "pra_rka_catatan"("pra_rka_id", "versi");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_skpd_id_fkey" FOREIGN KEY ("skpd_id") REFERENCES "skpd"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pegawai" ADD CONSTRAINT "pegawai_skpd_id_fkey" FOREIGN KEY ("skpd_id") REFERENCES "skpd"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pra_rka" ADD CONSTRAINT "pra_rka_skpd_id_fkey" FOREIGN KEY ("skpd_id") REFERENCES "skpd"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pra_rka" ADD CONSTRAINT "pra_rka_dibuat_oleh_fkey" FOREIGN KEY ("dibuat_oleh") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pra_rka_rincian" ADD CONSTRAINT "pra_rka_rincian_pra_rka_id_fkey" FOREIGN KEY ("pra_rka_id") REFERENCES "pra_rka"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pra_rka_riwayat" ADD CONSTRAINT "pra_rka_riwayat_pra_rka_id_fkey" FOREIGN KEY ("pra_rka_id") REFERENCES "pra_rka"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pra_rka_riwayat" ADD CONSTRAINT "pra_rka_riwayat_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pra_rka_versi" ADD CONSTRAINT "pra_rka_versi_pra_rka_id_fkey" FOREIGN KEY ("pra_rka_id") REFERENCES "pra_rka"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pra_rka_catatan" ADD CONSTRAINT "pra_rka_catatan_pra_rka_id_fkey" FOREIGN KEY ("pra_rka_id") REFERENCES "pra_rka"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pra_rka_catatan" ADD CONSTRAINT "pra_rka_catatan_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

