-- SIMPRO Migration 06: Soft Delete / Archive Proyek & Kolom Profil Pengguna (No Telepon & Avatar)
-- Idempotent for MySQL 8.0

-- 1. Kolom created_by, is_archived, deleted_at pada tabel proyek
SET @has_proyek_created_by := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'proyek' AND COLUMN_NAME = 'created_by'
);
SET @sql_add_pcb := IF(
    @has_proyek_created_by = 0,
    'ALTER TABLE proyek ADD COLUMN created_by INT NULL DEFAULT NULL',
    'SELECT 1'
);
PREPARE stmt_pcb FROM @sql_add_pcb;
EXECUTE stmt_pcb;
DEALLOCATE PREPARE stmt_pcb;

SET @has_proyek_archived := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'proyek' AND COLUMN_NAME = 'is_archived'
);
SET @sql_add_parch := IF(
    @has_proyek_archived = 0,
    'ALTER TABLE proyek ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0',
    'SELECT 1'
);
PREPARE stmt_parch FROM @sql_add_parch;
EXECUTE stmt_parch;
DEALLOCATE PREPARE stmt_parch;

SET @has_proyek_deleted_at := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'proyek' AND COLUMN_NAME = 'deleted_at'
);
SET @sql_add_pdel := IF(
    @has_proyek_deleted_at = 0,
    'ALTER TABLE proyek ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL',
    'SELECT 1'
);
PREPARE stmt_pdel FROM @sql_add_pdel;
EXECUTE stmt_pdel;
DEALLOCATE PREPARE stmt_pdel;

-- 2. Kolom no_telepon & avatar pada tabel users
SET @has_user_phone := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'no_telepon'
);
SET @sql_add_uphone := IF(
    @has_user_phone = 0,
    'ALTER TABLE users ADD COLUMN no_telepon VARCHAR(30) NULL DEFAULT NULL AFTER email',
    'SELECT 1'
);
PREPARE stmt_uphone FROM @sql_add_uphone;
EXECUTE stmt_uphone;
DEALLOCATE PREPARE stmt_uphone;

SET @has_user_avatar := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'avatar'
);
SET @sql_add_uavatar := IF(
    @has_user_avatar = 0,
    'ALTER TABLE users ADD COLUMN avatar LONGTEXT NULL DEFAULT NULL AFTER no_telepon',
    'SELECT 1'
);
PREPARE stmt_uavatar FROM @sql_add_uavatar;
EXECUTE stmt_uavatar;
DEALLOCATE PREPARE stmt_uavatar;
