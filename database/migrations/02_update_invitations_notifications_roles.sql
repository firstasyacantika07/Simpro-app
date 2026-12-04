-- SIMPRO Migration 02: Upgrade existing schema for Dynamic Roles, Direct Invitations, and In-App Notifications
-- Idempotent for MySQL 8.0

-- 1. Pastikan users.posisi & proyek_anggota.role_proyek fleksibel (VARCHAR, bukan ENUM terbatas)
ALTER TABLE users
    MODIFY COLUMN posisi VARCHAR(100) NULL DEFAULT NULL,
    MODIFY COLUMN role VARCHAR(50) NOT NULL DEFAULT 'user';

-- 2. Pastikan project_roles memiliki kolom is_system untuk melindungi role inti sistem
SET @has_is_system := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'project_roles' AND COLUMN_NAME = 'is_system'
);
SET @sql_add_is_system := IF(
    @has_is_system = 0,
    'ALTER TABLE project_roles ADD COLUMN is_system TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active',
    'SELECT 1'
);
PREPARE stmt_sys FROM @sql_add_is_system;
EXECUTE stmt_sys;
DEALLOCATE PREPARE stmt_sys;

INSERT INTO project_roles (role_name, description, is_active, is_system) VALUES
    ('SuperAdmin', 'Administrator utama pengelola sistem, role, dan hak akses global.', 1, 1),
    ('Project Manager', 'Pengelola utama proyek konstruksi, zona bangunan, tim, dan laporan.', 1, 1),
    ('Admin Proyek', 'Pengelola administrasi proyek dan stok Material On Site (MOS).', 1, 0),
    ('Logistik', 'Pengelola penerimaan material, supplier, dan riwayat MOS.', 1, 0),
    ('QS (Quantity Surveyor)', 'Pengelola input dan revisi progress fisik harian proyek.', 1, 0),
    ('Staff Proyek', 'Anggota proyek dengan akses lihat dokumentasi, aktivitas, dan data proyek.', 1, 0)
ON DUPLICATE KEY UPDATE
    is_system = GREATEST(is_system, VALUES(is_system));

UPDATE project_roles
SET is_system = 1, is_active = 1
WHERE LOWER(role_name) IN ('superadmin', 'project manager');

-- 3. Seed default role_permissions jika belum ada
INSERT IGNORE INTO role_permissions (role_name, permission_key, is_allowed) VALUES
    ('SuperAdmin', 'project.manage', 1),
    ('SuperAdmin', 'building.manage', 1),
    ('SuperAdmin', 'member.invite', 1),
    ('SuperAdmin', 'progress.view', 1),
    ('SuperAdmin', 'progress.create', 1),
    ('SuperAdmin', 'progress.export', 1),
    ('SuperAdmin', 'mos.view', 1),
    ('SuperAdmin', 'mos.manage', 1),
    ('SuperAdmin', 'mos.export', 1),
    ('SuperAdmin', 'analytics.view', 1),

    ('Project Manager', 'project.manage', 1),
    ('Project Manager', 'building.manage', 1),
    ('Project Manager', 'member.invite', 1),
    ('Project Manager', 'progress.view', 1),
    ('Project Manager', 'progress.create', 1),
    ('Project Manager', 'progress.export', 1),
    ('Project Manager', 'mos.view', 1),
    ('Project Manager', 'mos.manage', 1),
    ('Project Manager', 'mos.export', 1),
    ('Project Manager', 'analytics.view', 1),

    ('Admin Proyek', 'project.manage', 0),
    ('Admin Proyek', 'building.manage', 0),
    ('Admin Proyek', 'member.invite', 0),
    ('Admin Proyek', 'progress.view', 1),
    ('Admin Proyek', 'progress.create', 0),
    ('Admin Proyek', 'progress.export', 1),
    ('Admin Proyek', 'mos.view', 1),
    ('Admin Proyek', 'mos.manage', 1),
    ('Admin Proyek', 'mos.export', 1),
    ('Admin Proyek', 'analytics.view', 1),

    ('Logistik', 'project.manage', 0),
    ('Logistik', 'building.manage', 0),
    ('Logistik', 'member.invite', 0),
    ('Logistik', 'progress.view', 0),
    ('Logistik', 'progress.create', 0),
    ('Logistik', 'progress.export', 0),
    ('Logistik', 'mos.view', 1),
    ('Logistik', 'mos.manage', 1),
    ('Logistik', 'mos.export', 1),
    ('Logistik', 'analytics.view', 1),

    ('QS (Quantity Surveyor)', 'project.manage', 0),
    ('QS (Quantity Surveyor)', 'building.manage', 0),
    ('QS (Quantity Surveyor)', 'member.invite', 0),
    ('QS (Quantity Surveyor)', 'progress.view', 1),
    ('QS (Quantity Surveyor)', 'progress.create', 1),
    ('QS (Quantity Surveyor)', 'progress.export', 1),
    ('QS (Quantity Surveyor)', 'mos.view', 0),
    ('QS (Quantity Surveyor)', 'mos.manage', 0),
    ('QS (Quantity Surveyor)', 'mos.export', 0),
    ('QS (Quantity Surveyor)', 'analytics.view', 1),

    ('Staff Proyek', 'project.manage', 0),
    ('Staff Proyek', 'building.manage', 0),
    ('Staff Proyek', 'member.invite', 0),
    ('Staff Proyek', 'progress.view', 1),
    ('Staff Proyek', 'progress.create', 0),
    ('Staff Proyek', 'progress.export', 0),
    ('Staff Proyek', 'mos.view', 1),
    ('Staff Proyek', 'mos.manage', 0),
    ('Staff Proyek', 'mos.export', 0),
    ('Staff Proyek', 'analytics.view', 1);

-- 4. Normalisasi status project_invitations -> Pending, Accepted, Rejected, Expired, Cancelled
ALTER TABLE project_invitations
    MODIFY COLUMN status VARCHAR(30) NOT NULL DEFAULT 'Pending';

UPDATE project_invitations
SET status = CASE
    WHEN LOWER(status) IN ('pending', 'pending_approval', 'approved') THEN 'Pending'
    WHEN LOWER(status) IN ('active', 'accepted') THEN 'Accepted'
    WHEN LOWER(status) = 'rejected' THEN 'Rejected'
    WHEN LOWER(status) = 'expired' THEN 'Expired'
    WHEN LOWER(status) = 'cancelled' THEN 'Cancelled'
    ELSE 'Pending'
END;

ALTER TABLE project_invitations
    MODIFY COLUMN status ENUM('Pending', 'Accepted', 'Rejected', 'Expired', 'Cancelled') NOT NULL DEFAULT 'Pending';

-- 5. Seed default site_contents jika kosong
INSERT IGNORE INTO site_contents (content_key, section_label, title, subtitle, body, cta_text) VALUES
    ('login_hero', 'Halaman Login (Panel Kiri)', 'The future of site management.', 'Monitoring Proyek Konstruksi Terpadu', 'Kelola alur kerja konstruksi, stok Material On Site (MOS), dan laporan progres harian dengan koordinasi tim yang terstruktur.', 'Sign In'),
    ('portal_empty_state', 'Portal Empty State Pengguna Baru', 'Belum Tergabung dalam Proyek', 'Menunggu Undangan Project Manager', 'Akun Anda sudah aktif, namun saat ini Anda belum tergabung ke proyek mana pun. Silakan tunggu undangan dari Project Manager atau periksa notifikasi/email Anda.', 'Periksa Undangan');
