-- CreateTable
CREATE TABLE "pagu_skpd" (
    "id" SERIAL NOT NULL,
    "tahun" INTEGER NOT NULL,
    "skpd_id" INTEGER NOT NULL,
    "nilai" BIGINT NOT NULL,
    "catatan" TEXT,
    "diubah_oleh" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "pagu_skpd_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pagu_bidang" (
    "id" SERIAL NOT NULL,
    "tahun" INTEGER NOT NULL,
    "bidang_id" INTEGER NOT NULL,
    "nilai" BIGINT NOT NULL,
    "diubah_oleh" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "pagu_bidang_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pagu_skpd_tahun_skpd_id_key" ON "pagu_skpd"("tahun", "skpd_id");

-- CreateIndex
CREATE UNIQUE INDEX "pagu_bidang_tahun_bidang_id_key" ON "pagu_bidang"("tahun", "bidang_id");

-- AddForeignKey
ALTER TABLE "pagu_skpd" ADD CONSTRAINT "pagu_skpd_skpd_id_fkey" FOREIGN KEY ("skpd_id") REFERENCES "skpd"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagu_skpd" ADD CONSTRAINT "pagu_skpd_diubah_oleh_fkey" FOREIGN KEY ("diubah_oleh") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagu_bidang" ADD CONSTRAINT "pagu_bidang_bidang_id_fkey" FOREIGN KEY ("bidang_id") REFERENCES "bidang"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagu_bidang" ADD CONSTRAINT "pagu_bidang_diubah_oleh_fkey" FOREIGN KEY ("diubah_oleh") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

