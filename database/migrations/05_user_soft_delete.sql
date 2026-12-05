-- SIMPRO Migration 05: Soft Delete Column for Users
-- Idempotent for MySQL 8.0

SET @has_deleted_at := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'deleted_at'
);
SET @sql_add_deleted_at := IF(
    @has_deleted_at = 0,
    'ALTER TABLE users ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL AFTER is_active',
    'SELECT 1'
);
PREPARE stmt_da FROM @sql_add_deleted_at;
EXECUTE stmt_da;
DEALLOCATE PREPARE stmt_da;
