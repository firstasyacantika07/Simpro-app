-- Migration 07: Dukungan CRUD lengkap & soft-delete pada tabel material_master
-- Menambahkan kolom keterangan, is_active, deleted_at, dan updated_at tanpa mengubah tabel mos historis

SET @db_name = DATABASE();

SET @has_ket = (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db_name
      AND TABLE_NAME = 'material_master'
      AND COLUMN_NAME = 'keterangan'
);
SET @sql_ket = IF(
    @has_ket = 0,
    'ALTER TABLE material_master ADD COLUMN keterangan TEXT NULL DEFAULT NULL AFTER kategori',
    'SELECT 1'
);
PREPARE stmt_ket FROM @sql_ket;
EXECUTE stmt_ket;
DEALLOCATE PREPARE stmt_ket;

SET @has_active = (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db_name
      AND TABLE_NAME = 'material_master'
      AND COLUMN_NAME = 'is_active'
);
SET @sql_active = IF(
    @has_active = 0,
    'ALTER TABLE material_master ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER keterangan',
    'SELECT 1'
);
PREPARE stmt_active FROM @sql_active;
EXECUTE stmt_active;
DEALLOCATE PREPARE stmt_active;

SET @has_deleted = (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db_name
      AND TABLE_NAME = 'material_master'
      AND COLUMN_NAME = 'deleted_at'
);
SET @sql_deleted = IF(
    @has_deleted = 0,
    'ALTER TABLE material_master ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL AFTER is_active',
    'SELECT 1'
);
PREPARE stmt_deleted FROM @sql_deleted;
EXECUTE stmt_deleted;
DEALLOCATE PREPARE stmt_deleted;

SET @has_updated = (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db_name
      AND TABLE_NAME = 'material_master'
      AND COLUMN_NAME = 'updated_at'
);
SET @sql_updated = IF(
    @has_updated = 0,
    'ALTER TABLE material_master ADD COLUMN updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at',
    'SELECT 1'
);
PREPARE stmt_updated FROM @sql_updated;
EXECUTE stmt_updated;
DEALLOCATE PREPARE stmt_updated;
