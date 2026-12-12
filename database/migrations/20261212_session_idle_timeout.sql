-- Migration: Dukungan Validasi Idle Timeout Sesi di Backend
-- Tanggal: 2026-12-12

ALTER TABLE refresh_tokens
  ADD COLUMN IF NOT EXISTS last_activity_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP AFTER expires_at;
