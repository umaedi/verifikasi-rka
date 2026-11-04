-- CreateEnum
CREATE TYPE "role" AS ENUM ('admin', 'verifikator', 'none');

-- CreateEnum
CREATE TYPE "document_status" AS ENUM ('DRAFT', 'EXTRACTING', 'EXTRACTED', 'EXTRACTED_NEEDS_REVIEW', 'VALIDATED', 'REVIEWED', 'FINAL', 'FAILED');

-- CreateEnum
CREATE TYPE "severity" AS ENUM ('E', 'W', 'I');

-- CreateEnum
CREATE TYPE "finding_status" AS ENUM ('OPEN', 'ACCEPT', 'OVERRIDE', 'FALSE_POSITIVE');

-- CreateTable
CREATE TABLE "regulations" (
    "id" TEXT NOT NULL,
    "short" TEXT NOT NULL,
    "nomor" TEXT NOT NULL,
    "judul" TEXT NOT NULL,
    "ditetapkan" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "sections" JSONB NOT NULL,

    CONSTRAINT "regulations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "master_imports" (
    "id" SERIAL NOT NULL,
    "imported_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source_hash" TEXT NOT NULL,
    "counts" JSONB NOT NULL,

    CONSTRAINT "master_imports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "master_subkegiatan" (
    "kode" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "uraian" TEXT NOT NULL,
    "kinerja" TEXT NOT NULL DEFAULT '',
    "indikator" TEXT NOT NULL DEFAULT '',
    "satuan" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "versi_regulasi" TEXT NOT NULL DEFAULT '',
    "versi_terakhir_aktif" TEXT NOT NULL DEFAULT '',
    "berlaku_mulai" TEXT NOT NULL DEFAULT '',
    "berlaku_sampai" TEXT NOT NULL DEFAULT '',
    "sumber_dokumen" TEXT NOT NULL DEFAULT '',
    "sumber_halaman" TEXT NOT NULL DEFAULT '',
    "halaman_penonaktifan" TEXT NOT NULL DEFAULT '',
    "bukti_status" TEXT NOT NULL DEFAULT '',
    "kode_lama" TEXT NOT NULL DEFAULT '',
    "kode_pengganti" TEXT NOT NULL DEFAULT '',
    "wildcard" TEXT NOT NULL DEFAULT '',
    "confidence" DOUBLE PRECISION NOT NULL,
    "status_validasi" TEXT NOT NULL DEFAULT 'provisional',
    "verified_by" TEXT NOT NULL DEFAULT '',
    "verified_at" TEXT NOT NULL DEFAULT '',
    "catatan" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "master_subkegiatan_pkey" PRIMARY KEY ("kode")
);

-- CreateTable
CREATE TABLE "master_hierarki" (
    "kode" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "uraian" TEXT NOT NULL,
    "induk" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "versi_terakhir_aktif" TEXT NOT NULL DEFAULT '',
    "berlaku_mulai" TEXT NOT NULL DEFAULT '',
    "berlaku_sampai" TEXT NOT NULL DEFAULT '',
    "sumber_dokumen" TEXT NOT NULL DEFAULT '',
    "sumber_halaman" TEXT NOT NULL DEFAULT '',
    "wildcard" TEXT NOT NULL DEFAULT '',
    "confidence" DOUBLE PRECISION NOT NULL,
    "status_validasi" TEXT NOT NULL DEFAULT 'provisional',
    "catatan" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "master_hierarki_pkey" PRIMARY KEY ("kode")
);

-- CreateTable
CREATE TABLE "subkegiatan_history" (
    "id" SERIAL NOT NULL,
    "kode" TEXT NOT NULL,
    "versi" TEXT NOT NULL,
    "short" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "uraian" TEXT NOT NULL,
    "kinerja" TEXT NOT NULL DEFAULT '',
    "indikator" TEXT NOT NULL DEFAULT '',
    "satuan" TEXT NOT NULL DEFAULT '',
    "halaman" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "subkegiatan_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "penonaktifan" (
    "id" SERIAL NOT NULL,
    "kode" TEXT NOT NULL,
    "versi" TEXT NOT NULL,
    "short" TEXT NOT NULL,
    "uraian" TEXT NOT NULL,
    "halaman" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "penonaktifan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "master_organisasi" (
    "id" SERIAL NOT NULL,
    "kode" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "uraian" TEXT NOT NULL,
    "kode_1" TEXT NOT NULL DEFAULT '',
    "kode_2" TEXT NOT NULL DEFAULT '',
    "kode_3" TEXT NOT NULL DEFAULT '',
    "kode_4" TEXT NOT NULL DEFAULT '',
    "kode_5" TEXT NOT NULL DEFAULT '',
    "kode_6" TEXT NOT NULL DEFAULT '',
    "urusan" TEXT NOT NULL DEFAULT '',
    "flag" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "versi_regulasi" TEXT NOT NULL DEFAULT '',
    "versi_terakhir_aktif" TEXT NOT NULL DEFAULT '',
    "berlaku_mulai" TEXT NOT NULL DEFAULT '',
    "berlaku_sampai" TEXT NOT NULL DEFAULT '',
    "sumber_dokumen" TEXT NOT NULL DEFAULT '',
    "sumber_halaman" TEXT NOT NULL DEFAULT '',
    "halaman_penonaktifan" TEXT NOT NULL DEFAULT '',
    "tahun_penonaktifan" TEXT NOT NULL DEFAULT '',
    "bukti_status" TEXT NOT NULL DEFAULT '',
    "confidence" DOUBLE PRECISION NOT NULL,
    "status_validasi" TEXT NOT NULL DEFAULT 'provisional',
    "verified_by" TEXT NOT NULL DEFAULT '',
    "verified_at" TEXT NOT NULL DEFAULT '',
    "catatan" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "master_organisasi_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "master_sumber_pendanaan" (
    "kode" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "uraian" TEXT NOT NULL,
    "kode_1" TEXT NOT NULL DEFAULT '',
    "kode_2" TEXT NOT NULL DEFAULT '',
    "kode_3" TEXT NOT NULL DEFAULT '',
    "kode_4" TEXT NOT NULL DEFAULT '',
    "kode_5" TEXT NOT NULL DEFAULT '',
    "kode_6" TEXT NOT NULL DEFAULT '',
    "urusan" TEXT NOT NULL DEFAULT '',
    "flag" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "versi_regulasi" TEXT NOT NULL DEFAULT '',
    "versi_terakhir_aktif" TEXT NOT NULL DEFAULT '',
    "berlaku_mulai" TEXT NOT NULL DEFAULT '',
    "berlaku_sampai" TEXT NOT NULL DEFAULT '',
    "sumber_dokumen" TEXT NOT NULL DEFAULT '',
    "sumber_halaman" TEXT NOT NULL DEFAULT '',
    "halaman_penonaktifan" TEXT NOT NULL DEFAULT '',
    "tahun_penonaktifan" TEXT NOT NULL DEFAULT '',
    "bukti_status" TEXT NOT NULL DEFAULT '',
    "confidence" DOUBLE PRECISION NOT NULL,
    "status_validasi" TEXT NOT NULL DEFAULT 'provisional',
    "verified_by" TEXT NOT NULL DEFAULT '',
    "verified_at" TEXT NOT NULL DEFAULT '',
    "catatan" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "master_sumber_pendanaan_pkey" PRIMARY KEY ("kode")
);

-- CreateTable
CREATE TABLE "master_rekening" (
    "kode" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "uraian" TEXT NOT NULL,
    "kode_1" TEXT NOT NULL DEFAULT '',
    "kode_2" TEXT NOT NULL DEFAULT '',
    "kode_3" TEXT NOT NULL DEFAULT '',
    "kode_4" TEXT NOT NULL DEFAULT '',
    "kode_5" TEXT NOT NULL DEFAULT '',
    "kode_6" TEXT NOT NULL DEFAULT '',
    "urusan" TEXT NOT NULL DEFAULT '',
    "flag" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "versi_regulasi" TEXT NOT NULL DEFAULT '',
    "versi_terakhir_aktif" TEXT NOT NULL DEFAULT '',
    "berlaku_mulai" TEXT NOT NULL DEFAULT '',
    "berlaku_sampai" TEXT NOT NULL DEFAULT '',
    "sumber_dokumen" TEXT NOT NULL DEFAULT '',
    "sumber_halaman" TEXT NOT NULL DEFAULT '',
    "halaman_penonaktifan" TEXT NOT NULL DEFAULT '',
    "tahun_penonaktifan" TEXT NOT NULL DEFAULT '',
    "bukti_status" TEXT NOT NULL DEFAULT '',
    "confidence" DOUBLE PRECISION NOT NULL,
    "status_validasi" TEXT NOT NULL DEFAULT 'provisional',
    "verified_by" TEXT NOT NULL DEFAULT '',
    "verified_at" TEXT NOT NULL DEFAULT '',
    "catatan" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "master_rekening_pkey" PRIMARY KEY ("kode")
);

-- CreateTable
CREATE TABLE "lampiran_history" (
    "id" SERIAL NOT NULL,
    "bagian" TEXT NOT NULL,
    "kode" TEXT NOT NULL,
    "versi" TEXT NOT NULL,
    "short" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "uraian" TEXT NOT NULL,
    "halaman" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "lampiran_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "penonaktifan_lampiran" (
    "id" SERIAL NOT NULL,
    "section" TEXT NOT NULL,
    "kode" TEXT NOT NULL,
    "versi" TEXT NOT NULL,
    "short" TEXT NOT NULL,
    "uraian" TEXT NOT NULL,
    "tahun" TEXT NOT NULL DEFAULT '',
    "halaman" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "penonaktifan_lampiran_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "siaptuba_id" TEXT,
    "nama" TEXT NOT NULL,
    "email" TEXT,
    "photo" TEXT,
    "opd_id" TEXT,
    "opd_nama" TEXT,
    "role" "role" NOT NULL DEFAULT 'none',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_login_at" TIMESTAMPTZ,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "file_name" TEXT NOT NULL,
    "file_path" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "file_size" INTEGER NOT NULL,
    "jenis" TEXT NOT NULL,
    "tahun_anggaran" INTEGER NOT NULL,
    "tanggal_acuan" DATE NOT NULL,
    "status" "document_status" NOT NULL DEFAULT 'DRAFT',
    "progress" JSONB NOT NULL DEFAULT '[]',
    "error_message" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_at" TIMESTAMPTZ,
    "halaman" INTEGER,
    "tanggal_dokumen" DATE,
    "skpd" TEXT,
    "sub_kegiatan_kode" TEXT,
    "sub_kegiatan_uraian" TEXT,
    "total_anggaran" BIGINT,
    "skor" INTEGER,
    "jumlah_e" INTEGER NOT NULL DEFAULT 0,
    "jumlah_w" INTEGER NOT NULL DEFAULT 0,
    "jumlah_i" INTEGER NOT NULL DEFAULT 0,
    "ekstraksi" JSONB,
    "cakupan_rule" JSONB,
    "engine_version" TEXT,
    "uploaded_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "findings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "document_id" UUID NOT NULL,
    "urutan" INTEGER NOT NULL,
    "rule_id" TEXT NOT NULL,
    "severity" "severity" NOT NULL,
    "pesan" TEXT NOT NULL,
    "halaman" INTEGER,
    "baris" TEXT,
    "kode" TEXT,
    "diharapkan" TEXT,
    "aktual" TEXT,
    "rujukan" TEXT,
    "master_provisional" BOOLEAN NOT NULL DEFAULT false,
    "status" "finding_status" NOT NULL DEFAULT 'OPEN',
    "note" TEXT,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ,

    CONSTRAINT "findings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "master_subkegiatan_status_idx" ON "master_subkegiatan"("status");

-- CreateIndex
CREATE INDEX "subkegiatan_history_kode_idx" ON "subkegiatan_history"("kode");

-- CreateIndex
CREATE INDEX "penonaktifan_kode_idx" ON "penonaktifan"("kode");

-- CreateIndex
CREATE INDEX "master_organisasi_kode_idx" ON "master_organisasi"("kode");

-- CreateIndex
CREATE INDEX "lampiran_history_bagian_kode_idx" ON "lampiran_history"("bagian", "kode");

-- CreateIndex
CREATE INDEX "penonaktifan_lampiran_kode_idx" ON "penonaktifan_lampiran"("kode");

-- CreateIndex
CREATE UNIQUE INDEX "users_siaptuba_id_key" ON "users"("siaptuba_id");

-- CreateIndex
CREATE UNIQUE INDEX "documents_sha256_key" ON "documents"("sha256");

-- CreateIndex
CREATE INDEX "documents_status_created_at_idx" ON "documents"("status", "created_at");

-- CreateIndex
CREATE INDEX "findings_document_id_urutan_idx" ON "findings"("document_id", "urutan");

-- CreateIndex
CREATE INDEX "audit_logs_entity_entity_id_idx" ON "audit_logs"("entity", "entity_id");

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "findings" ADD CONSTRAINT "findings_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "findings" ADD CONSTRAINT "findings_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
