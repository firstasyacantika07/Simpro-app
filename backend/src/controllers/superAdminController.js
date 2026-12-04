const db = require('../config/db');
const {
  PERMISSION_CATALOG,
  getActiveProjectRolesFromDb,
  buildFallbackPermissionsForRole,
  isSystemProtectedRole,
  normalizeSystemRole,
  normalizePosisi,
  getPosisiDisplayLabel,
  isValidOfficialPosisi,
} = require('../config/permissionCatalog');
const {
  listAllInvitationsForSuperAdmin,
  reviewInvitation,
  logActivity,
} = require('../services/invitationService');

async function getSystemOverview(req, res) {
  try {
    const [[userStats]] = await db.query(
      `SELECT
         COUNT(*) AS total_users,
         SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_users,
         SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END) AS inactive_users
       FROM users`
    );

    const [[projectStats]] = await db.query(
      `SELECT
         COUNT(*) AS total_projects,
         SUM(CASE WHEN LOWER(status) IN ('berjalan', 'aktif') THEN 1 ELSE 0 END) AS active_projects,
         ROUND(COALESCE(AVG(persentase_progres), 0), 2) AS avg_progress
       FROM proyek`
    );

    const [[mosStats]] = await db.query(
      `SELECT
         COUNT(*) AS total_mos_items,
         COALESCE(SUM(COALESCE(jumlah_masuk, jumlah, 0)), 0) AS total_masuk,
         COALESCE(SUM(COALESCE(jumlah_terpakai, 0)), 0) AS total_terpakai
       FROM mos`
    );

    const [[progressStats]] = await db.query(
      `SELECT COUNT(*) AS total_progress_reports FROM progress_harian`
    );

    const [roleDistribution] = await db.query(
      `SELECT
         CASE
           WHEN LOWER(REPLACE(TRIM(role), ' ', '_')) IN ('superadmin', 'super_admin') THEN 'Super Admin'
           ELSE COALESCE(NULLIF(posisi, ''), 'belum_ditentukan')
         END AS role_label,
         COUNT(*) AS total
       FROM users
       GROUP BY role_label
       ORDER BY total DESC`
    );

    const [userGrowth] = await db.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m') AS bulan, COUNT(*) AS pengguna
       FROM users
       WHERE created_at IS NOT NULL
       GROUP BY bulan
       ORDER BY bulan ASC
       LIMIT 12`
    );

    const [projectGrowth] = await db.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m') AS bulan, COUNT(*) AS proyek
       FROM proyek
       WHERE created_at IS NOT NULL
       GROUP BY bulan
       ORDER BY bulan ASC
       LIMIT 12`
    );

    const monthMap = new Map();
    userGrowth.forEach((r) => {
      monthMap.set(r.bulan, { bulan: r.bulan, pengguna: Number(r.pengguna || 0), proyek: 0 });
    });
    projectGrowth.forEach((r) => {
      const existing = monthMap.get(r.bulan) || { bulan: r.bulan, pengguna: 0, proyek: 0 };
      existing.proyek = Number(r.proyek || 0);
      monthMap.set(r.bulan, existing);
    });

    const growthSeries = Array.from(monthMap.values()).sort((a, b) =>
      a.bulan.localeCompare(b.bulan)
    );

    const [crossProjectMos] = await db.query(
      `SELECT m.id, m.proyek_id, p.nama_proyek, m.kode_material, m.nama_material,
              COALESCE(m.jumlah_masuk, m.jumlah, 0) AS jumlah_masuk,
              COALESCE(m.jumlah_terpakai, 0) AS jumlah_terpakai,
              m.satuan, m.tanggal_masuk
       FROM mos m
       LEFT JOIN proyek p ON p.id = m.proyek_id
       ORDER BY COALESCE(m.tanggal_update, m.tanggal_masuk, m.created_at) DESC, m.id DESC
       LIMIT 100`
    );

    return res.json({
      data: {
        kpis: {
          total_users: Number(userStats?.total_users || 0),
          active_users: Number(userStats?.active_users || 0),
          inactive_users: Number(userStats?.inactive_users || 0),
          total_projects: Number(projectStats?.total_projects || 0),
          active_projects: Number(projectStats?.active_projects || 0),
          avg_progress: Number(projectStats?.avg_progress || 0),
          total_mos_items: Number(mosStats?.total_mos_items || 0),
          total_mos_sisa: Number(
            Math.max(
              Number(mosStats?.total_masuk || 0) - Number(mosStats?.total_terpakai || 0),
              0
            ).toFixed(2)
          ),
          total_progress_reports: Number(progressStats?.total_progress_reports || 0),
        },
        role_distribution: roleDistribution.map((r) => ({
          name: r.role_label === 'Super Admin' ? 'Super Admin' : getPosisiDisplayLabel(r.role_label),
          value: Number(r.total || 0),
        })),
        growth_series: growthSeries,
        cross_project_mos: crossProjectMos,
      },
    });
  } catch (err) {
    console.error('SuperAdmin getSystemOverview error:', err);
    return res.status(500).json({ message: 'Gagal memuat ringkasan analitik sistem.' });
  }
}

async function getAllUsers(req, res) {
  try {
    const [users] = await db.query(
      `SELECT id, nama, email, posisi, role, is_active, created_at, updated_at
       FROM users
       ORDER BY id DESC`
    );

    const [members] = await db.query(
      `SELECT pm.user_id, pm.project_id, pm.role_code, pm.status, p.nama_proyek
       FROM project_members pm
       INNER JOIN proyek p ON p.id = pm.project_id
       WHERE pm.status = 'active'`
    );

    const byUser = new Map();
    for (const m of members) {
      if (!byUser.has(m.user_id)) byUser.set(m.user_id, []);
      byUser.get(m.user_id).push(m);
    }

    const enriched = users.map((u) => {
      const sysRole = normalizeSystemRole(u.role) === 'super_admin' ? 'super_admin' : 'user';
      const normPosisi = sysRole === 'super_admin' ? null : normalizePosisi(u.posisi);
      return {
        ...u,
        role: sysRole,
        posisi: normPosisi,
        posisi_label: sysRole === 'super_admin' ? 'Super Admin' : getPosisiDisplayLabel(normPosisi),
        is_active: Number(u.is_active) !== 0,
        memberships: byUser.get(u.id) || [],
      };
    });

    return res.json({ data: enriched });
  } catch (err) {
    console.error('SuperAdmin getAllUsers error:', err);
    return res.status(500).json({ message: 'Gagal memuat daftar pengguna.' });
  }
}

async function updateUserRole(req, res) {
  const targetUserId = Number(req.params.id);
  const rawSystemRole = req.body?.role !== undefined ? String(req.body.role).trim() : null;
  const rawPosisi = req.body?.posisi !== undefined ? req.body.posisi : undefined;
  const nextActive = req.body?.is_active !== undefined ? Boolean(req.body.is_active) : null;
  const projectId = req.body?.project_id ? Number(req.body.project_id) : null;

  if (!targetUserId) {
    return res.status(400).json({ message: 'ID pengguna tidak valid.' });
  }

  let nextSystemRole = null;
  if (rawSystemRole !== null) {
    const normalizedRole = normalizeSystemRole(rawSystemRole);
    if (!['user', 'super_admin'].includes(normalizedRole)) {
      return res.status(400).json({
        message: 'Role sistem tidak valid. Hanya menerima "super_admin" atau "user".',
      });
    }
    nextSystemRole = normalizedRole;
  }

  if (targetUserId === Number(req.user.id) && nextActive === false) {
    return res.status(400).json({ message: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      `SELECT id, nama, email, role, posisi, is_active,
              COALESCE(token_version, 1) AS token_version
       FROM users WHERE id = ? LIMIT 1 FOR UPDATE`,
      [targetUserId]
    );
    if (!existingRows.length) {
      await conn.rollback();
      return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });
    }

    const targetUser = existingRows[0];
    const currentSysRole = normalizeSystemRole(targetUser.role) === 'super_admin' ? 'super_admin' : 'user';
    const resultingSysRole = nextSystemRole || currentSysRole;

    // Lindungi agar sistem tidak kehilangan satu-satunya super_admin aktif
    const isDemotingOrDisabling =
      currentSysRole === 'super_admin' &&
      ((nextSystemRole && nextSystemRole !== 'super_admin') || nextActive === false);

    if (isDemotingOrDisabling) {
      const [[saCount]] = await conn.query(
        `SELECT COUNT(*) AS cnt
         FROM users
         WHERE LOWER(REPLACE(TRIM(role), ' ', '_')) IN ('superadmin', 'super_admin')
           AND is_active = 1`
      );
      if (Number(saCount?.cnt || 0) <= 1) {
        await conn.rollback();
        return res.status(400).json({
          message: 'Tidak dapat menurunkan atau menonaktifkan Super Admin terakhir yang aktif.',
        });
      }
    }

    let resolvedPosisi = undefined;
    if (resultingSysRole === 'super_admin') {
      // super_admin tidak menggunakan atribut posisi
      resolvedPosisi = null;
    } else if (rawPosisi !== undefined) {
      if (rawPosisi === null || String(rawPosisi).trim() === '') {
        resolvedPosisi = null;
      } else {
        const check = await isValidOfficialPosisi(rawPosisi);
        if (!check.valid) {
          await conn.rollback();
          return res.status(400).json({
            message: `Posisi "${rawPosisi}" tidak valid atau tidak aktif pada konfigurasi sistem.`,
          });
        }
        resolvedPosisi = check.posisi;
      }
    }

    const updates = [];
    const values = [];

    if (nextSystemRole !== null) {
      updates.push('role = ?');
      values.push(nextSystemRole);
    }
    if (resolvedPosisi !== undefined) {
      updates.push('posisi = ?');
      values.push(resolvedPosisi);
    }
    if (nextActive !== null) {
      updates.push('is_active = ?');
      values.push(nextActive ? 1 : 0);
    }

    if (!updates.length && !projectId) {
      await conn.rollback();
      return res.status(400).json({ message: 'Tidak ada perubahan yang dikirim.' });
    }

    // Selalu naikkan token_version saat role/posisi/status diubah agar token lama langsung tidak berlaku
    updates.push('token_version = COALESCE(token_version, 1) + 1');

    values.push(targetUserId);
    await conn.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values);

    // Cabut semua refresh token aktif milik pengguna tersebut
    await conn.query(
      'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
      [targetUserId]
    ).catch(() => {});

    // Sinkronkan posisi di keanggotaan proyek agar hak akses proyek langsung mengikuti posisi terbaru
    if (resultingSysRole === 'user' && resolvedPosisi !== undefined) {
      if (projectId && resolvedPosisi) {
        await conn.query(
          `INSERT INTO project_members (project_id, user_id, role_code, status)
           VALUES (?, ?, ?, 'active')
           ON DUPLICATE KEY UPDATE role_code = VALUES(role_code), status = 'active'`,
          [projectId, targetUserId, getPosisiDisplayLabel(resolvedPosisi)]
        );
      } else if (!projectId) {
        if (resolvedPosisi === null) {
          await conn.query(
            `UPDATE project_members SET status = 'inactive' WHERE user_id = ?`,
            [targetUserId]
          ).catch(() => {});
          await conn.query(
            `UPDATE proyek_anggota SET status = 'inactive' WHERE user_id = ?`,
            [targetUserId]
          ).catch(() => {});
        } else {
          const nextLabel = getPosisiDisplayLabel(resolvedPosisi);
          await conn.query(
            `UPDATE project_members SET role_code = ? WHERE user_id = ? AND status = 'active'`,
            [nextLabel, targetUserId]
          ).catch(() => {});
          await conn.query(
            `UPDATE proyek_anggota SET role_proyek = ? WHERE user_id = ? AND status IN ('active', 'accepted')`,
            [nextLabel, targetUserId]
          ).catch(() => {});
        }
      }
    }

    const [updatedRows] = await conn.query(
      `SELECT id, nama, email, role, posisi, is_active,
              COALESCE(token_version, 1) AS token_version
       FROM users WHERE id = ? LIMIT 1`,
      [targetUserId]
    );
    const updatedRow = updatedRows[0];
    const finalRole =
      normalizeSystemRole(updatedRow.role) === 'super_admin' ? 'super_admin' : 'user';
    const finalPosisi = finalRole === 'super_admin' ? null : normalizePosisi(updatedRow.posisi);

    await conn.commit();

    await logActivity(db, {
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'USER_ROLE_UPDATED',
      entityType: 'users',
      entityId: targetUserId,
      projectId,
      details: {
        role: finalRole,
        posisi: finalPosisi,
        is_active: Number(updatedRow.is_active) !== 0,
      },
      ipAddress: req.ip,
    });

    return res.json({
      message: 'Role dan posisi pengguna berhasil diperbarui dan sesi lama diinvalidasi.',
      data: {
        id: updatedRow.id,
        nama: updatedRow.nama,
        email: updatedRow.email,
        role: finalRole,
        posisi: finalPosisi,
        posisi_label: finalRole === 'super_admin' ? 'Super Admin' : getPosisiDisplayLabel(finalPosisi),
        is_active: Number(updatedRow.is_active) !== 0,
        token_version: Number(updatedRow.token_version || 1),
      },
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('SuperAdmin updateUserRole error:', err);
    return res.status(500).json({ message: 'Gagal memperbarui role dan posisi pengguna.' });
  } finally {
    conn.release();
  }
}

async function getAllProjects(req, res) {
  try {
    const [rows] = await db.query(
      `SELECT p.*,
              (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id = p.id AND pm.status = 'active') AS total_anggota,
              (SELECT COUNT(*) FROM proyek_bangunan pb WHERE pb.proyek_id = p.id) AS total_bangunan
       FROM proyek p
       ORDER BY p.created_at DESC, p.id DESC`
    );
    return res.json({ data: rows });
  } catch (err) {
    console.error('SuperAdmin getAllProjects error:', err);
    return res.status(500).json({ message: 'Gagal memuat seluruh proyek.' });
  }
}

async function getInvitations(req, res) {
  try {
    const status = String(req.query?.status || '').trim();
    const rows = await listAllInvitationsForSuperAdmin(status);
    return res.json({ data: rows });
  } catch (err) {
    console.error('SuperAdmin getInvitations error:', err);
    return res.status(500).json({ message: 'Gagal memuat permintaan undangan.' });
  }
}

async function reviewInvitationRequest(req, res) {
  try {
    const invitationId = Number(req.params.id);
    const decision = req.body?.decision || req.body?.action;
    const approvedRoleCode = req.body?.approved_role_code || req.body?.role_code;
    const rejectionReason = req.body?.rejection_reason || req.body?.reason;

    const result = await reviewInvitation({
      superAdminUser: req.user,
      invitationId,
      decision,
      approvedRoleCode,
      rejectionReason,
      ipAddress: req.ip,
    });

    return res.json(result);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error('SuperAdmin reviewInvitation error:', err);
    return res.status(500).json({ message: 'Gagal memproses tinjauan undangan.' });
  }
}

async function getPermissionsMatrix(req, res) {
  try {
    const activeRoles = await getActiveProjectRolesFromDb({ includeSuperAdmin: false });
    const roles = activeRoles.map((r) => r.role_name);

    const [permRows] = await db.query(
      'SELECT role_name, permission_key, is_allowed FROM role_permissions'
    );

    const matrix = {};
    roles.forEach((roleName) => {
      matrix[roleName] = buildFallbackPermissionsForRole(roleName);
    });

    permRows.forEach((row) => {
      const matchedRole = roles.find(
        (r) => r.toLowerCase() === String(row.role_name || '').toLowerCase()
      );
      if (!matchedRole) return;
      matrix[matchedRole][row.permission_key] = Number(row.is_allowed) === 1;
    });

    return res.json({
      data: {
        catalog: PERMISSION_CATALOG,
        roles,
        matrix,
      },
    });
  } catch (err) {
    console.error('SuperAdmin getPermissionsMatrix error:', err);
    return res.status(500).json({ message: 'Gagal memuat matriks permission.' });
  }
}

async function updateRolePermissions(req, res) {
  const roleName = decodeURIComponent(String(req.params.roleName || '').trim());
  const permissions = req.body?.permissions;

  if (!roleName || !permissions || typeof permissions !== 'object') {
    return res.status(400).json({ message: 'Nama role dan daftar permission wajib disertakan.' });
  }

  if (roleName.toLowerCase() === 'superadmin') {
    return res.status(403).json({
      message: 'Hak akses SuperAdmin bersifat penuh dan dilindungi oleh sistem.',
    });
  }

  try {
    const [roleRows] = await db.query(
      'SELECT role_name FROM project_roles WHERE LOWER(role_name) = LOWER(?) LIMIT 1',
      [roleName]
    );
    const canonicalRoleName = roleRows?.[0]?.role_name || roleName;
    if (isSystemProtectedRole(canonicalRoleName) && permissions['project.manage'] === false) {
      // Tetap boleh diatur selain mencabut akses inti, atau peringatan
    }

    const validKeys = new Set(PERMISSION_CATALOG.map((p) => p.key));
    const entries = Object.entries(permissions).filter(([k]) => validKeys.has(k));

    for (const [permKey, allowed] of entries) {
      await db.query(
        `INSERT INTO role_permissions (role_name, permission_key, is_allowed)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE is_allowed = VALUES(is_allowed)`,
        [canonicalRoleName, permKey, allowed ? 1 : 0]
      );
    }

    await logActivity(db, {
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'ROLE_PERMISSIONS_UPDATED',
      entityType: 'role_permissions',
      details: { role_name: canonicalRoleName, updated_count: entries.length },
      ipAddress: req.ip,
    });

    return res.json({ message: `Permission untuk role "${canonicalRoleName}" berhasil disimpan.` });
  } catch (err) {
    console.error('SuperAdmin updateRolePermissions error:', err);
    return res.status(500).json({ message: 'Gagal menyimpan konfigurasi permission.' });
  }
}

async function getWebsiteContents(req, res) {
  try {
    const [rows] = await db.query(
      `SELECT sc.*, u.nama AS updated_by_nama
       FROM site_contents sc
       LEFT JOIN users u ON u.id = sc.updated_by
       ORDER BY sc.id ASC`
    );
    return res.json({ data: rows });
  } catch (err) {
    console.error('SuperAdmin getWebsiteContents error:', err);
    return res.status(500).json({ message: 'Gagal memuat konten website.' });
  }
}

async function updateWebsiteContent(req, res) {
  const contentKey = String(req.params.contentKey || '').trim();
  const title = String(req.body?.title || '').trim();
  const subtitle = req.body?.subtitle !== undefined ? String(req.body.subtitle || '').trim() : null;
  const body = req.body?.body !== undefined ? String(req.body.body || '').trim() : null;
  const ctaText = req.body?.cta_text !== undefined ? String(req.body.cta_text || '').trim() : null;

  if (!contentKey || !title) {
    return res.status(400).json({ message: 'Key konten dan judul wajib diisi.' });
  }

  try {
    const [result] = await db.query(
      `UPDATE site_contents
       SET title = ?, subtitle = ?, body = ?, cta_text = ?, updated_by = ?
       WHERE content_key = ?`,
      [title, subtitle, body, ctaText, req.user.id, contentKey]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Bagian konten tidak ditemukan.' });
    }

    await logActivity(db, {
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'WEBSITE_CONTENT_UPDATED',
      entityType: 'site_contents',
      details: { content_key: contentKey, title },
      ipAddress: req.ip,
    });

    return res.json({ message: 'Konten website berhasil diperbarui.' });
  } catch (err) {
    console.error('SuperAdmin updateWebsiteContent error:', err);
    return res.status(500).json({ message: 'Gagal memperbarui konten website.' });
  }
}

async function getActivityLogs(req, res) {
  try {
    const limit = Math.min(Math.max(Number(req.query?.limit) || 100, 1), 500);
    const [rows] = await db.query(
      `SELECT al.*, u.nama AS actor_nama, u.email AS actor_email, p.nama_proyek
       FROM activity_logs al
       LEFT JOIN users u ON u.id = al.actor_user_id
       LEFT JOIN proyek p ON p.id = al.project_id
       ORDER BY al.created_at DESC, al.id DESC
       LIMIT ?`,
      [limit]
    );
    return res.json({ data: rows });
  } catch (err) {
    console.error('SuperAdmin getActivityLogs error:', err);
    return res.status(500).json({ message: 'Gagal memuat log aktivitas sistem.' });
  }
}

module.exports = {
  getSystemOverview,
  getAllUsers,
  updateUserRole,
  getAllProjects,
  getInvitations,
  reviewInvitationRequest,
  getPermissionsMatrix,
  updateRolePermissions,
  getWebsiteContents,
  updateWebsiteContent,
  getActivityLogs,
};