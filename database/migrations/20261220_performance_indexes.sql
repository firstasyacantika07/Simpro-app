-- Safe performance indexes for SIMPRO query patterns (non-destructive)
-- Run manually if needed; ensureSchema.js also applies these idempotently on startup.

ALTER TABLE project_members
  ADD INDEX idx_pm_project_status (project_id, status),
  ADD INDEX idx_pm_user_status (user_id, status);

ALTER TABLE progress_harian
  ADD INDEX idx_ph_proyek_status_bangunan (proyek_id, status, bangunan_id, tanggal_laporan);

ALTER TABLE proyek
  ADD INDEX idx_proyek_active_created (deleted_at, is_archived, created_at);

ALTER TABLE proyek_bangunan
  ADD INDEX idx_pb_proyek (proyek_id);

ALTER TABLE project_invitations
  ADD INDEX idx_inv_email_status (invited_email, status),
  ADD INDEX idx_inv_project_status (project_id, status);

ALTER TABLE mos
  ADD INDEX idx_mos_proyek_tgl (proyek_id, tanggal_masuk);
