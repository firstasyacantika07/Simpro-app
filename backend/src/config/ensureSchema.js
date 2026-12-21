const db = require('./db');
const {
  DEFAULT_PROJECT_ROLES,
  buildFallbackPermissionsForRole,
} = require('./permissionCatalog');

async function ensureColumn(tableName, columnName, alterSql) {
  const [rows] = await db.query(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    [tableName, columnName]
  );
  if (Number(rows?.[0]?.cnt || 0) === 0) {
    await db.query(alterSql);
  }
}

async function ensureIndex(tableName, indexName, alterSql) {
  const [rows] = await db.query(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND INDEX_NAME = ?`,
    [tableName, indexName]
  );
  if (Number(rows?.[0]?.cnt || 0) === 0) {
    await db.query(alterSql);
  }
}

async function ensureSchema() {
  try {
    // 1. Pastikan users.role dan users.posisi siap untuk normalisasi dua atribut
    await db.query(`
      ALTER TABLE users
      MODIFY COLUMN posisi VARCHAR(100) NULL DEFAULT NULL,
      MODIFY COLUMN role VARCHAR(50) NOT NULL DEFAULT 'user'
    `).catch(() => {});

    await ensureColumn(
      'users',
      'is_active',
      'ALTER TABLE users ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1'
    ).catch(() => {});

    await ensureColumn(
      'users',
      'token_version',
      'ALTER TABLE users ADD COLUMN token_version INT NOT NULL DEFAULT 1 AFTER is_active'
    ).catch(() => {});

    await ensureColumn(
      'users',
      'deleted_at',
      'ALTER TABLE users ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL AFTER is_active'
    ).catch(() => {});

    // Normalisasi nilai users.role -> 'super_admin' | 'user'
    await db.query(`
      UPDATE users
      SET role = CASE
        WHEN LOWER(REPLACE(TRIM(role), ' ', '_')) IN ('superadmin', 'super_admin') THEN 'super_admin'
        ELSE 'user'
      END
    `).catch(() => {});

    // Normalisasi users.posisi -> canonical key; super_admin tidak perlu posisi
    await db.query(`
      UPDATE users SET posisi = NULL WHERE role = 'super_admin'
    `).catch(() => {});

    await db.query(`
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
      WHERE role = 'user'
    `).catch(() => {});

    await db.query(`
      ALTER TABLE users
      MODIFY COLUMN role ENUM('super_admin', 'user') NOT NULL DEFAULT 'user'
    `).catch(() => {});

    // 2. Tabel project_roles + kolom is_system + posisi_code
    await db.query(`
      CREATE TABLE IF NOT EXISTS project_roles (
        id INT AUTO_INCREMENT PRIMARY KEY,
        role_name VARCHAR(100) NOT NULL,
        posisi_code VARCHAR(100) NULL,
        description VARCHAR(255) NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        is_system TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_project_roles_name (role_name)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await ensureColumn(
      'project_roles',
      'is_system',
      'ALTER TABLE project_roles ADD COLUMN is_system TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active'
    );
    await ensureColumn(
      'project_roles',
      'posisi_code',
      'ALTER TABLE project_roles ADD COLUMN posisi_code VARCHAR(100) NULL AFTER role_name'
    ).catch(() => {});

    // 3. Tabel role_permissions
    await db.query(`
      CREATE TABLE IF NOT EXISTS role_permissions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        role_name VARCHAR(100) NOT NULL,
        permission_key VARCHAR(100) NOT NULL,
        is_allowed TINYINT(1) NOT NULL DEFAULT 0,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_role_perm (role_name, permission_key)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 4. Tabel notifications
    await db.query(`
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
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 5. Tabel refresh_tokens & activity_logs
    await db.query(`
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
        KEY idx_rt_user (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.query(`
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
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 6. Kolom & status pada project_invitations
    await ensureColumn(
      'project_invitations',
      'invited_user_id',
      'ALTER TABLE project_invitations ADD COLUMN invited_user_id INT NULL AFTER invited_email'
    ).catch(() => {});
    await ensureColumn(
      'project_invitations',
      'responded_at',
      'ALTER TABLE project_invitations ADD COLUMN responded_at DATETIME NULL AFTER accepted_at'
    ).catch(() => {});
    await ensureColumn(
      'project_invitations',
      'cancelled_at',
      'ALTER TABLE project_invitations ADD COLUMN cancelled_at DATETIME NULL AFTER responded_at'
    ).catch(() => {});
    await ensureColumn(
      'project_invitations',
      'resent_at',
      'ALTER TABLE project_invitations ADD COLUMN resent_at DATETIME NULL AFTER cancelled_at'
    ).catch(() => {});
    await ensureColumn(
      'project_invitations',
      'resent_count',
      'ALTER TABLE project_invitations ADD COLUMN resent_count INT NOT NULL DEFAULT 0 AFTER resent_at'
    ).catch(() => {});

    await db.query(`
      ALTER TABLE project_invitations
      MODIFY COLUMN status VARCHAR(30) NOT NULL DEFAULT 'Pending'
    `).catch(() => {});

    await db.query(`
      UPDATE project_invitations
      SET status = CASE
        WHEN LOWER(status) IN ('pending', 'pending_approval', 'approved') THEN 'Pending'
        WHEN LOWER(status) IN ('active', 'accepted') THEN 'Accepted'
        WHEN LOWER(status) = 'rejected' THEN 'Rejected'
        WHEN LOWER(status) = 'expired' THEN 'Expired'
        WHEN LOWER(status) = 'cancelled' THEN 'Cancelled'
        ELSE 'Pending'
      END
      WHERE status NOT IN ('Pending', 'Accepted', 'Rejected', 'Expired', 'Cancelled')
    `).catch(() => {});

    await db.query(`
      ALTER TABLE project_invitations
      MODIFY COLUMN status ENUM('Pending', 'Accepted', 'Rejected', 'Expired', 'Cancelled') NOT NULL DEFAULT 'Pending'
    `).catch(() => {});

    // 7. Seed default roles & default permissions secara idempoten
    for (const r of DEFAULT_PROJECT_ROLES) {
      await db.query(
        `INSERT INTO project_roles (role_name, posisi_code, description, is_active, is_system)
         VALUES (?, ?, ?, 1, ?)
         ON DUPLICATE KEY UPDATE
           posisi_code = COALESCE(NULLIF(posisi_code, ''), VALUES(posisi_code)),
           is_system = GREATEST(COALESCE(is_system, 0), VALUES(is_system))`,
        [r.role_name, r.posisi_code, r.description, r.is_system ? 1 : 0]
      );

      const defaults = buildFallbackPermissionsForRole(r.posisi_code || r.role_name);
      for (const [permKey, allowed] of Object.entries(defaults)) {
        await db.query(
          `INSERT IGNORE INTO role_permissions (role_name, permission_key, is_allowed)
           VALUES (?, ?, ?)`,
          [r.role_name, permKey, allowed ? 1 : 0]
        );
      }
    }

    await ensureColumn(
      'material_master',
      'keterangan',
      'ALTER TABLE material_master ADD COLUMN keterangan TEXT NULL DEFAULT NULL AFTER kategori'
    ).catch(() => {});
    await ensureColumn(
      'material_master',
      'is_active',
      'ALTER TABLE material_master ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER keterangan'
    ).catch(() => {});
    await ensureColumn(
      'material_master',
      'deleted_at',
      'ALTER TABLE material_master ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL AFTER is_active'
    ).catch(() => {});
    await ensureColumn(
      'material_master',
      'updated_at',
      'ALTER TABLE material_master ADD COLUMN updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at'
    ).catch(() => {});

    // 8. Sinkronisasi awal material_master dari data historis mos hanya jika material_master masih kosong
    try {
      const [[mmCount]] = await db.query('SELECT COUNT(*) AS cnt FROM material_master');
      if (Number(mmCount?.cnt || 0) === 0) {
        const [histRows] = await db.query(
          `SELECT MIN(TRIM(kode_material)) AS kode_material,
                  TRIM(nama_material) AS nama_material,
                  COALESCE(NULLIF(TRIM(satuan), ''), 'Unit') AS satuan
           FROM mos
           WHERE TRIM(COALESCE(nama_material, '')) <> ''
           GROUP BY LOWER(TRIM(nama_material)), LOWER(COALESCE(NULLIF(TRIM(satuan), ''), 'Unit'))`
        );
        for (let idx = 0; idx < histRows.length; idx += 1) {
          const item = histRows[idx];
          const code = item.kode_material || `MAT-HIST-${idx + 1}`;
          await db
            .query(
              `INSERT IGNORE INTO material_master (kode_material, nama_material, satuan, kategori)
               VALUES (?, ?, ?, 'Material Utama')`,
              [code, item.nama_material, item.satuan]
            )
            .catch(() => {});
        }
      }
    } catch (_) {
      // Abaikan jika tabel material_master/mos belum dibuat
    }

    // 9. Pastikan kolom proyek mendukung created_by, is_archived, deleted_at serta progress_harian mendukung status/revision_count
    await ensureColumn(
      'proyek',
      'created_by',
      'ALTER TABLE proyek ADD COLUMN created_by INT NULL DEFAULT NULL'
    ).catch(() => {});
    await ensureColumn(
      'proyek',
      'is_archived',
      'ALTER TABLE proyek ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0'
    ).catch(() => {});
    await ensureColumn(
      'proyek',
      'deleted_at',
      'ALTER TABLE proyek ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL'
    ).catch(() => {});

    await ensureColumn(
      'users',
      'no_telepon',
      'ALTER TABLE users ADD COLUMN no_telepon VARCHAR(30) NULL DEFAULT NULL AFTER email'
    ).catch(() => {});
    await ensureColumn(
      'users',
      'avatar',
      'ALTER TABLE users ADD COLUMN avatar LONGTEXT NULL DEFAULT NULL AFTER no_telepon'
    ).catch(() => {});

    await ensureColumn(
      'progress_harian',
      'status',
      "ALTER TABLE progress_harian ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'submitted'"
    ).catch(() => {});
    await ensureColumn(
      'progress_harian',
      'revision_count',
      'ALTER TABLE progress_harian ADD COLUMN revision_count INT NOT NULL DEFAULT 0'
    ).catch(() => {});

    // 10. Tabel progress_images untuk penyimpanan terstruktur WebP + thumbnail dokumentasi laporan
    await db.query(`
      CREATE TABLE IF NOT EXISTS progress_images (
        id INT AUTO_INCREMENT PRIMARY KEY,
        progress_id INT NOT NULL,
        proyek_id INT NOT NULL,
        original_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(50) NOT NULL DEFAULT 'image/webp',
        original_size INT UNSIGNED NOT NULL DEFAULT 0,
        file_size INT UNSIGNED NOT NULL DEFAULT 0,
        thumb_size INT UNSIGNED NOT NULL DEFAULT 0,
        width INT UNSIGNED NULL DEFAULT NULL,
        height INT UNSIGNED NULL DEFAULT NULL,
        file_path VARCHAR(500) NOT NULL,
        thumb_path VARCHAR(500) NOT NULL,
        created_by INT NULL DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        KEY idx_progress_images_progress (progress_id),
        KEY idx_progress_images_proyek (proyek_id),
        CONSTRAINT fk_progress_images_progress FOREIGN KEY (progress_id)
          REFERENCES progress_harian(id) ON DELETE CASCADE,
        CONSTRAINT fk_progress_images_proyek FOREIGN KEY (proyek_id)
          REFERENCES proyek(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 11. Tabel auth_rate_limits (shared store MySQL untuk rate limiting login & reset password)
    await db.query(`
      CREATE TABLE IF NOT EXISTS auth_rate_limits (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        scope VARCHAR(40) NOT NULL,
        rate_key VARCHAR(191) NOT NULL,
        attempts INT NOT NULL DEFAULT 0,
        window_started_at DATETIME NOT NULL,
        blocked_until DATETIME NULL DEFAULT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_auth_rate_scope_key (scope, rate_key),
        KEY idx_auth_rate_blocked (blocked_until)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 12. Tabel password_reset_tokens untuk alur lupa password aman (SHA-256 hash, one-time, 15 menit)
    await db.query(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        token_hash CHAR(64) NOT NULL,
        expires_at DATETIME NOT NULL,
        used_at DATETIME NULL DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_prt_token_hash (token_hash),
        KEY idx_prt_user_id (user_id),
        KEY idx_prt_expires_at (expires_at),
        CONSTRAINT fk_prt_user FOREIGN KEY (user_id)
          REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 13. Kolom last_activity_at pada refresh_tokens untuk validasi idle timeout di backend
    await ensureColumn(
      'refresh_tokens',
      'last_activity_at',
      'ALTER TABLE refresh_tokens ADD COLUMN last_activity_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP AFTER expires_at'
    ).catch(() => {});

    // 14. Index performa berbasis pola query aktual (aman & idempotent)
    await Promise.all([
      ensureIndex(
        'project_members',
        'idx_pm_project_status',
        'ALTER TABLE project_members ADD INDEX idx_pm_project_status (project_id, status)'
      ).catch(() => {}),
      ensureIndex(
        'project_members',
        'idx_pm_user_status',
        'ALTER TABLE project_members ADD INDEX idx_pm_user_status (user_id, status)'
      ).catch(() => {}),
      ensureIndex(
        'progress_harian',
        'idx_ph_proyek_status_bangunan',
        'ALTER TABLE progress_harian ADD INDEX idx_ph_proyek_status_bangunan (proyek_id, status, bangunan_id, tanggal_laporan)'
      ).catch(() => {}),
      ensureIndex(
        'proyek',
        'idx_proyek_active_created',
        'ALTER TABLE proyek ADD INDEX idx_proyek_active_created (deleted_at, is_archived, created_at)'
      ).catch(() => {}),
      ensureIndex(
        'proyek_bangunan',
        'idx_pb_proyek',
        'ALTER TABLE proyek_bangunan ADD INDEX idx_pb_proyek (proyek_id)'
      ).catch(() => {}),
      ensureIndex(
        'project_invitations',
        'idx_inv_email_status',
        'ALTER TABLE project_invitations ADD INDEX idx_inv_email_status (invited_email, status)'
      ).catch(() => {}),
      ensureIndex(
        'project_invitations',
        'idx_inv_project_status',
        'ALTER TABLE project_invitations ADD INDEX idx_inv_project_status (project_id, status)'
      ).catch(() => {}),
      ensureIndex(
        'mos',
        'idx_mos_proyek_tgl',
        'ALTER TABLE mos ADD INDEX idx_mos_proyek_tgl (proyek_id, tanggal_masuk)'
      ).catch(() => {}),
    ]);

    console.log('[DB SCHEMA] Verifikasi skema SIMPRO (Role & Posisi) selesai.');
  } catch (err) {
    console.warn('[DB SCHEMA WARN]:', err.message);
  }
}

module.exports = { ensureSchema };
