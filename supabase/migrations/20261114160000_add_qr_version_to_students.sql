-- =============================================================
-- Migration: Add qr_version to students table
-- Ref: Task QR & Student ID Card
-- =============================================================

ALTER TABLE public.students
ADD COLUMN IF NOT EXISTS qr_version INT NOT NULL DEFAULT 1;

COMMENT ON COLUMN public.students.qr_version IS 'Nomor versi QR aktif untuk mendukung penerbitan ulang kartu yang hilang';
