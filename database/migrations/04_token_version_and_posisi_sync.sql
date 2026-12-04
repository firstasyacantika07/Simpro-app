-- SIMPRO Migration 04: Token Version & Session Invalidation for Role/Posisi Changes
-- Idempotent for MySQL 8.0

SET @has_token_version := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'token_version'
);
SET @sql_add_tv := IF(
    @has_token_version = 0,
    'ALTER TABLE users ADD COLUMN token_version INT NOT NULL DEFAULT 1 AFTER is_active',
    'SELECT 1'
);
PREPARE stmt_tv FROM @sql_add_tv;
EXECUTE stmt_tv;
DEALLOCATE PREPARE stmt_tv;
