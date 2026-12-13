-- Pencarian kode rekening berdasarkan makna (D53). pgvector hanya untuk database ini.
CREATE EXTENSION IF NOT EXISTS vector;

-- Pengetahuan AI per kode rekening: BUKAN bagian master Kepmendagri. Uraian & keterangan resmi tetap
-- di master_rekening (sumber kebenaran). Tanpa foreign key agar impor master (TRUNCATE) tidak terhalang.
CREATE TABLE "rekening_cari" (
    "kode" TEXT NOT NULL,
    "teks_sumber" TEXT NOT NULL,
    "pengetahuan_ai" TEXT NOT NULL DEFAULT '',
    "model_llm" TEXT NOT NULL DEFAULT '',
    "model_embedding" TEXT NOT NULL,
    "embedding" vector(768) NOT NULL,
    "diperbarui_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rekening_cari_pkey" PRIMARY KEY ("kode")
);

CREATE INDEX "rekening_cari_embedding_idx" ON "rekening_cari" USING hnsw ("embedding" vector_cosine_ops);
