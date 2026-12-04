-- SIMPRO Migration 03: Separation of Role (super_admin | user) and Posisi (project_manager | admin_proyek | qs | logistik | staff_proyek)
-- Idempotent for MySQL 8.0

-- 1. Pastikan users.role dan users.posisi bertipe fleksibel terlebih dahulu sebelum normalisasi data
ALTER TABLE users
    MODIFY COLUMN role VARCHAR(50) NOT NULL DEFAULT 'user',
    MODIFY COLUMN posisi VARCHAR(100) NULL DEFAULT NULL;

-- 2. Normalisasi data users.role menjadi strictly 'super_admin' atau 'user'
UPDATE users
SET role = CASE
    WHEN LOWER(REPLACE(TRIM(role), ' ', '_')) IN ('superadmin', 'super_admin') THEN 'super_admin'
    ELSE 'user'
END;

-- 3. Normalisasi users.posisi (untuk super_admin posisi tidak perlu dicek -> NULL)
UPDATE users
SET posisi = NULL
WHERE role = 'super_admin';

UPDATE users
SET posisi = CASE
    WHEN posisi IS NULL OR TRIM(posisi) = '' THEN NULL
    WHEN LOWER(TRIM(posisi)) IN ('pm', 'project manager', 'proyek manager', 'project_manager') THEN 'project_manager'
    WHEN LOWER(TRIM(posisi)) IN ('admin proyek', 'admin_proyek', 'admin') THEN 'admin_proyek'
    WHEN LOWER(TRIM(posisi)) IN ('qs', 'qs (quantity surveyor)', 'quantity surveyor') THEN 'qs'
    WHEN LOWER(TRIM(posisi)) IN ('logistik') THEN 'logistik'
    WHEN LOWER(TRIM(posisi)) IN ('staff proyek', 'staff_proyek', 'staff') THEN 'staff_proyek'
    ELSE posisi
END
WHERE role = 'user';

-- 4. Kunci users.role hanya ke dua kategori utama ('super_admin', 'user')
ALTER TABLE users
    MODIFY COLUMN role ENUM('super_admin', 'user') NOT NULL DEFAULT 'user';

-- 5. Tambahkan kolom posisi_code di project_roles bila belum ada
SET @has_posisi_code := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'project_roles' AND COLUMN_NAME = 'posisi_code'
);
SET @sql_add_posisi_code := IF(
    @has_posisi_code = 0,
    'ALTER TABLE project_roles ADD COLUMN posisi_code VARCHAR(100) NULL AFTER role_name',
    'SELECT 1'
);
PREPARE stmt_pc FROM @sql_add_posisi_code;
EXECUTE stmt_pc;
DEALLOCATE PREPARE stmt_pc;

UPDATE project_roles
SET posisi_code = CASE
    WHEN LOWER(REPLACE(TRIM(role_name), ' ', '_')) IN ('superadmin', 'super_admin') THEN 'super_admin'
    WHEN LOWER(TRIM(role_name)) IN ('pm', 'project manager', 'proyek manager', 'project_manager') THEN 'project_manager'
    WHEN LOWER(TRIM(role_name)) IN ('admin proyek', 'admin_proyek', 'admin') THEN 'admin_proyek'
    WHEN LOWER(TRIM(role_name)) IN ('qs', 'qs (quantity surveyor)', 'quantity surveyor') THEN 'qs'
    WHEN LOWER(TRIM(role_name)) IN ('logistik') THEN 'logistik'
    WHEN LOWER(TRIM(role_name)) IN ('staff proyek', 'staff_proyek', 'staff') THEN 'staff_proyek'
    ELSE LOWER(REPLACE(TRIM(role_name), ' ', '_'))
END
WHERE posisi_code IS NULL OR TRIM(posisi_code) = '';
