-- Jenis dokumen kini menentukan profil ekstraksi: DPA (DPA / Perubahan DPA / DPPA) atau RKA.
-- Nilai lama "DPPA" memakai profil DPA.
UPDATE "documents" SET "jenis" = 'DPA' WHERE "jenis" = 'DPPA';
