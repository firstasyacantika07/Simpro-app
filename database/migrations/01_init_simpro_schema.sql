-- SIMPRO Initial Full Schema Migration (Idempotent)
-- Compatible with MySQL 8.0 & Docker Compose (/docker-entrypoint-initdb.d)

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    email VARCHAR(120) NOT NULL,
    posisi VARCHAR(100) NULL DEFAULT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'user',
    password VARCHAR(255) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    reset_token VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS proyek (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama_proyek VARCHAR(150) NOT NULL,
    lokasi VARCHAR(255) NULL,
    tanggal_mulai DATE NULL,
    target_selesai DATE NULL,
    persentase_progres DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(50) NOT NULL DEFAULT 'Perencanaan',
    gambar LONGTEXT NULL,
    created_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_proyek_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS proyek_bangunan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    proyek_id INT NOT NULL,
    nama_bangunan VARCHAR(150) NOT NULL,
    persentase_progres DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_bangunan_proyek_nama (proyek_id, nama_bangunan),
    CONSTRAINT fk_bangunan_proyek FOREIGN KEY (proyek_id) REFERENCES proyek(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_roles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    role_name VARCHAR(100) NOT NULL,
    description VARCHAR(255) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    is_system TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_project_roles_name (role_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    role_name VARCHAR(100) NOT NULL,
    permission_key VARCHAR(100) NOT NULL,
    is_allowed TINYINT(1) NOT NULL DEFAULT 0,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_role_perm (role_name, permission_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_members (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    user_id INT NOT NULL,
    role_code VARCHAR(100) NOT NULL,
    status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_project_member (project_id, user_id),
    KEY idx_pm_user (user_id),
    CONSTRAINT fk_pm_project FOREIGN KEY (project_id) REFERENCES proyek(id) ON DELETE CASCADE,
    CONSTRAINT fk_pm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS proyek_anggota (
    id INT AUTO_INCREMENT PRIMARY KEY,
    proyek_id INT NOT NULL,
    user_id INT NULL,
    email VARCHAR(120) NOT NULL,
    role_proyek VARCHAR(100) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    invited_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_proyek_anggota_email (proyek_id, email),
    KEY idx_pa_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_invitations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    invited_email VARCHAR(120) NOT NULL,
    invited_user_id INT NULL,
    requested_role_code VARCHAR(100) NOT NULL,
    approved_role_code VARCHAR(100) NULL,
    invited_by INT NOT NULL,
    reviewed_by INT NULL,
    reviewed_at DATETIME NULL,
    invite_token VARCHAR(128) NULL,
    expires_at DATETIME NULL,
    accepted_at DATETIME NULL,
    responded_at DATETIME NULL,
    cancelled_at DATETIME NULL,
    resent_at DATETIME NULL,
    resent_count INT NOT NULL DEFAULT 0,
    rejection_reason VARCHAR(255) NULL,
    status ENUM('Pending', 'Accepted', 'Rejected', 'Expired', 'Cancelled') NOT NULL DEFAULT 'Pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_pi_email (invited_email),
    KEY idx_pi_token (invite_token),
    KEY idx_pi_project_status (project_id, status),
    CONSTRAINT fk_pi_project FOREIGN KEY (project_id) REFERENCES proyek(id) ON DELETE CASCADE,
    CONSTRAINT fk_pi_inviter FOREIGN KEY (invited_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    type VARCHAR(60) NOT NULL DEFAULT 'project_invitation',
    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    entity_type VARCHAR(60) NULL,
    entity_id VARCHAR(64) NULL,
    project_id INT NULL,
    payload JSON NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    read_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_notif_user_read (user_id, is_read),
    CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS suppliers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama_supplier VARCHAR(150) NOT NULL,
    kontak VARCHAR(100) NULL,
    alamat VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_supplier_nama (nama_supplier)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS material_master (
    id INT AUTO_INCREMENT PRIMARY KEY,
    kode_material VARCHAR(60) NOT NULL,
    nama_material VARCHAR(150) NOT NULL,
    satuan VARCHAR(30) NOT NULL DEFAULT 'Unit',
    kategori VARCHAR(80) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_material_master_kode (kode_material)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    proyek_id INT NOT NULL,
    kode_material VARCHAR(60) NULL,
    nama_material VARCHAR(150) NOT NULL,
    tanggal_masuk DATE NULL,
    tanggal_update DATE NULL,
    jumlah DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    jumlah_masuk DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    jumlah_terpakai DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    satuan VARCHAR(30) NOT NULL DEFAULT 'Unit',
    supplier_id INT NULL,
    nama_supplier VARCHAR(150) NULL,
    no_surat_jalan VARCHAR(100) NULL,
    keterangan TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_mos_proyek (proyek_id),
    CONSTRAINT fk_mos_proyek FOREIGN KEY (proyek_id) REFERENCES proyek(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS progress_harian (
    id INT AUTO_INCREMENT PRIMARY KEY,
    proyek_id INT NOT NULL,
    bangunan_id INT NULL,
    nama_bangunan VARCHAR(150) NULL,
    pelaksana VARCHAR(120) NULL,
    uraian_pekerjaan TEXT NOT NULL,
    tanggal_laporan DATE NOT NULL,
    bobot_realisasi DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    catatan TEXT NULL,
    cuaca VARCHAR(80) NULL,
    dokumentasi LONGTEXT NULL,
    status ENUM('draft', 'submitted') NOT NULL DEFAULT 'submitted',
    revision_count INT NOT NULL DEFAULT 0,
    created_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_ph_proyek (proyek_id),
    KEY idx_ph_tanggal (tanggal_laporan),
    CONSTRAINT fk_ph_proyek FOREIGN KEY (proyek_id) REFERENCES proyek(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS progress_revisions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    progress_id INT NOT NULL,
    revision_no INT NOT NULL DEFAULT 1,
    status_snapshot VARCHAR(30) NOT NULL DEFAULT 'submitted',
    bobot_realisasi DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    uraian_pekerjaan TEXT NULL,
    catatan TEXT NULL,
    cuaca VARCHAR(80) NULL,
    revision_note VARCHAR(255) NULL,
    revised_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_prev_progress (progress_id),
    CONSTRAINT fk_prev_progress FOREIGN KEY (progress_id) REFERENCES progress_harian(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refresh_tokens (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token_hash VARCHAR(128) NOT NULL,
    expires_at DATETIME NOT NULL,
    revoked_at DATETIME NULL,
    user_agent VARCHAR(255) NULL,
    ip_address VARCHAR(64) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_rt_hash (token_hash),
    KEY idx_rt_user (user_id),
    CONSTRAINT fk_rt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    actor_user_id INT NULL,
    actor_role VARCHAR(100) NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(60) NULL,
    entity_id VARCHAR(64) NULL,
    project_id INT NULL,
    details JSON NULL,
    ip_address VARCHAR(64) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_al_created (created_at),
    KEY idx_al_project (project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_contents (
    id INT AUTO_INCREMENT PRIMARY KEY,
    content_key VARCHAR(80) NOT NULL,
    section_label VARCHAR(120) NOT NULL,
    title VARCHAR(255) NOT NULL,
    subtitle VARCHAR(255) NULL,
    body TEXT NULL,
    cta_text VARCHAR(100) NULL,
    updated_by INT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_site_content_key (content_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed default roles
INSERT INTO project_roles (role_name, description, is_active, is_system) VALUES
    ('SuperAdmin', 'Administrator utama pengelola sistem, role, dan hak akses global.', 1, 1),
    ('Project Manager', 'Pengelola utama proyek konstruksi, zona bangunan, tim, dan laporan.', 1, 1),
    ('Admin Proyek', 'Pengelola administrasi proyek dan stok Material On Site (MOS).', 1, 0),
    ('Logistik', 'Pengelola penerimaan material, supplier, dan riwayat MOS.', 1, 0),
    ('QS (Quantity Surveyor)', 'Pengelola input dan revisi progress fisik harian proyek.', 1, 0),
    ('Staff Proyek', 'Anggota proyek dengan akses lihat dokumentasi, aktivitas, dan data proyek.', 1, 0)
ON DUPLICATE KEY UPDATE
    is_system = GREATEST(is_system, VALUES(is_system));
