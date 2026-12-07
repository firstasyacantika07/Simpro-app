const bcrypt = require('bcryptjs');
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
  linkPendingInvitationsToNewUser,
  logActivity,
} = require('../services/invitationService');
const { validatePasswordStrength } = require('../utils/passwordValidation');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function syncUserProjectMemberships(
  conn,
  targetUserId,
  resultingSysRole,
  resolvedPosisi,
  projectId = null
) {
  if (resultingSysRole !== 'user' || resolvedPosisi === undefined) return;

  if (projectId && resolvedPosisi) {
    await conn.query(
      `INSERT INTO project_members (project_id, user_id, role_code, status)
       VALUES (?, ?, ?, 'active')
       ON DUPLICATE KEY UPDATE role_code = VALUES(role_code), status = 'active'`,
      [projectId, targetUserId, getPosisiDisplayLabel(resolvedPosisi)]
    );
    return;
  }

  if (!projectId) {
    if (resolvedPosisi === null) {
      await conn
        .query(`UPDATE project_members SET status = 'inactive' WHERE user_id = ?`, [targetUserId])
        .catch(() => {});
      await conn
        .query(`UPDATE proyek_anggota SET status = 'inactive' WHERE user_id = ?`, [targetUserId])
        .catch(() => {});
    } else {
      const nextLabel = getPosisiDisplayLabel(resolvedPosisi);
      await conn
        .query(`UPDATE project_members SET role_code = ? WHERE user_id = ? AND status = 'active'`, [
          nextLabel,
          targetUserId,
        ])
        .catch(() => {});
      await conn
        .query(
          `UPDATE proyek_anggota SET role_proyek = ? WHERE user_id = ? AND status IN ('active', 'accepted')`,
          [nextLabel, targetUserId]
        )
        .catch(() => {});
    }
  }
}

async function inspectUserRelations(connOrDb, targetUser) {
  const userId = Number(targetUser.id);
  const email = String(targetUser.email || '').trim().toLowerCase();

  const [[proyekRow]] = await connOrDb
    .query('SELECT COUNT(*) AS cnt FROM proyek WHERE created_by = ?', [userId])
    .catch(() => [[{ cnt: 0 }]]);

  const [[pmRow]] = await connOrDb
    .query('SELECT COUNT(*) AS cnt FROM project_members WHERE user_id = ?', [userId])
    .catch(() => [[{ cnt: 0 }]]);

  const [[paRow]] = await connOrDb
    .query(
      'SELECT COUNT(*) AS cnt FROM proyek_anggota WHERE user_id = ? OR LOWER(email) = LOWER(?)',
      [userId, email]
    )
    .catch(() => [[{ cnt: 0 }]]);

  const [[invRow]] = await connOrDb
    .query(
      `SELECT COUNT(*) AS cnt FROM project_invitations
       WHERE invited_by = ? OR invited_user_id = ? OR reviewed_by = ? OR LOWER(invited_email) = LOWER(?)`,
      [userId, userId, userId, email]
    )
    .catch(() => [[{ cnt: 0 }]]);

  const [[progRow]] = await connOrDb
    .query('SELECT COUNT(*) AS cnt FROM progress_harian WHERE created_by = ?', [userId])
    .catch(() => [[{ cnt: 0 }]]);

  const [[revRow]] = await connOrDb
    .query('SELECT COUNT(*) AS cnt FROM progress_revisions WHERE revised_by = ?', [userId])
    .catch(() => [[{ cnt: 0 }]]);

  const [[logRow]] = await connOrDb
    .query('SELECT COUNT(*) AS cnt FROM activity_logs WHERE actor_user_id = ?', [userId])
    .catch(() => [[{ cnt: 0 }]]);

  const [[cmsRow]] = await connOrDb
    .query('SELECT COUNT(*) AS cnt FROM site_contents WHERE updated_by = ?', [userId])
    .catch(() => [[{ cnt: 0 }]]);

  const projects = Number(proyekRow?.cnt || 0) + Number(pmRow?.cnt || 0) + Number(paRow?.cnt || 0);
  const invitations = Number(invRow?.cnt || 0);
  const reports = Number(progRow?.cnt || 0) + Number(revRow?.cnt || 0);
  const activities = Number(logRow?.cnt || 0) + Number(cmsRow?.cnt || 0);
  const total = projects + invitations + reports + activities;

  return {
    projects,
    invitations,
    reports,
    activities,
    total,
  };
}

async function getSystemOverview(req, res) {
  try {
    const [[userStats]] = await db.query(
      `SELECT
         COUNT(*) AS total_users,
         SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_users,
         SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END) AS inactive_users
       FROM users
       WHERE deleted_at IS NULL`
    );

    const [[projectStats]] = await db.query(
      `SELECT
         COUNT(*) AS total_projects,
         SUM(CASE WHEN LOWER(status) IN ('berjalan', 'aktif') THEN 1 ELSE 0 END) AS active_projects,
         ROUND(COALESCE(AVG(persentase_progres), 0), 2) AS avg_progress
       FROM proyek
       WHERE deleted_at IS NULL AND COALESCE(is_archived, 0) = 0`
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
       WHERE deleted_at IS NULL
       GROUP BY role_label
       ORDER BY total DESC`
    );

    const [userGrowth] = await db.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m') AS bulan, COUNT(*) AS pengguna
       FROM users
       WHERE deleted_at IS NULL AND created_at IS NOT NULL
       GROUP BY bulan
       ORDER BY bulan ASC
       LIMIT 12`
    );

    const [projectGrowth] = await db.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m') AS bulan, COUNT(*) AS proyek
       FROM proyek
       WHERE deleted_at IS NULL AND created_at IS NOT NULL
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
    const search = String(req.query?.search || '').trim();
    const roleFilter = String(req.query?.role || '').trim();
    const posisiFilter = String(req.query?.posisi || '').trim();
    const statusFilter = String(req.query?.status || '').trim().toLowerCase();
    const hasPagination = req.query?.page !== undefined || req.query?.limit !== undefined;
    const page = Math.max(Number(req.query?.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query?.limit) || 20, 1), 200);
    const offset = (page - 1) * limit;

    const conditions = ['deleted_at IS NULL'];
    const params = [];

    if (search) {
      const escaped = `%${search.replace(/[!%_]/g, '!$&')}%`;
      conditions.push(`(LOWER(nama) LIKE LOWER(?) ESCAPE '!' OR LOWER(email) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(posisi, '')) LIKE LOWER(?) ESCAPE '!')`);
      params.push(escaped, escaped, escaped);
    }

    if (roleFilter && roleFilter !== 'ALL') {
      const normRole = normalizeSystemRole(roleFilter);
      if (['super_admin', 'user'].includes(normRole)) {
        conditions.push('role = ?');
        params.push(normRole);
      }
    }

    if (posisiFilter && posisiFilter !== 'ALL') {
      if (posisiFilter === 'unassigned') {
        conditions.push(`(role = 'user' AND (posisi IS NULL OR TRIM(posisi) = ''))`);
      } else {
        const normPos = normalizePosisi(posisiFilter);
        if (normPos) {
          conditions.push('posisi = ?');
          params.push(normPos);
        }
      }
    }

    if (statusFilter === 'active' || statusFilter === 'aktif' || statusFilter === '1') {
      conditions.push('is_active = 1');
    } else if (statusFilter === 'inactive' || statusFilter === 'nonaktif' || statusFilter === '0') {
      conditions.push('is_active = 0');
    }

    const whereSql = `WHERE ${conditions.join(' AND ')}`;

    const [[countRow]] = await db.query(
      `SELECT COUNT(*) AS total FROM users ${whereSql}`,
      params
    );
    const total = Number(countRow?.total || 0);

    const limitSql = hasPagination ? 'LIMIT ? OFFSET ?' : '';
    const queryParams = hasPagination ? [...params, limit, offset] : params;

    const [users] = await db.query(
      `SELECT id, nama, email, posisi, role, is_active, created_at, updated_at
       FROM users
       ${whereSql}
       ORDER BY id DESC
       ${limitSql}`,
      queryParams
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
        id: u.id,
        nama: u.nama,
        email: u.email,
        role: sysRole,
        posisi: normPosisi,
        posisi_label: sysRole === 'super_admin' ? 'Super Admin' : getPosisiDisplayLabel(normPosisi),
        is_active: Number(u.is_active) !== 0,
        created_at: u.created_at,
        updated_at: u.updated_at,
        memberships: byUser.get(u.id) || [],
      };
    });

    return res.json({
      data: enriched,
      pagination: {
        total,
        page: hasPagination ? page : 1,
        limit: hasPagination ? limit : total || enriched.length,
        total_pages: hasPagination ? Math.max(Math.ceil(total / limit), 1) : 1,
      },
    });
  } catch (err) {
    console.error('SuperAdmin getAllUsers error:', err);
    return res.status(500).json({ message: 'Gagal memuat daftar pengguna.' });
  }
}

async function createUser(req, res) {
  const nama = String(req.body?.nama || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const rawRole = req.body?.role !== undefined ? String(req.body.role).trim() : 'user';
  const rawPosisi = req.body?.posisi !== undefined ? req.body.posisi : null;
  const isActive = req.body?.is_active !== undefined ? Boolean(req.body.is_active) : true;

  if (nama.length < 2) {
    return res.status(400).json({ field: 'nama', message: 'Nama lengkap minimal 2 karakter.' });
  }
  if (!email || !EMAIL_REGEX.test(email)) {
    return res.status(400).json({ field: 'email', message: 'Format email tidak valid.' });
  }
  const pwCheck = validatePasswordStrength(password);
  if (!pwCheck.valid) {
    return res.status(400).json({ field: 'password', message: pwCheck.message });
  }

  const normalizedRole = normalizeSystemRole(rawRole);
  if (!['user', 'super_admin'].includes(normalizedRole)) {
    return res.status(400).json({
      field: 'role',
      message: 'Role sistem tidak valid. Hanya menerima "super_admin" atau "user".',
    });
  }

  let resolvedPosisi = null;
  if (normalizedRole === 'user') {
    if (rawPosisi === null || String(rawPosisi).trim() === '') {
      return res.status(400).json({
        field: 'posisi',
        message: 'Posisi wajib dipilih untuk akun dengan role user.',
      });
    }
    const check = await isValidOfficialPosisi(rawPosisi);
    if (!check.valid) {
      return res.status(400).json({
        field: 'posisi',
        message: `Posisi "${rawPosisi}" tidak valid atau tidak aktif pada konfigurasi sistem.`,
      });
    }
    resolvedPosisi = check.posisi;
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [dupRows] = await conn.query(
      'SELECT id, deleted_at FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1',
      [email]
    );
    if (dupRows.length > 0) {
      await conn.rollback();
      const isSoftDeleted = Boolean(dupRows[0].deleted_at);
      return res.status(409).json({
        field: 'email',
        message: isSoftDeleted
          ? 'Email ini pernah terdaftar dan berada di arsip akun terhapus. Gunakan email lain.'
          : 'Email sudah terdaftar. Gunakan email lain.',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const [insertRes] = await conn.query(
      `INSERT INTO users (nama, email, password, role, posisi, is_active, token_version)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [nama, email, hashedPassword, normalizedRole, resolvedPosisi, isActive ? 1 : 0]
    );

    const createdId = insertRes.insertId;
    const createdRow = {
      id: createdId,
      nama,
      email,
      role: normalizedRole,
      posisi: resolvedPosisi,
      is_active: isActive ? 1 : 0,
    };

    if (normalizedRole === 'user') {
      await linkPendingInvitationsToNewUser(conn, createdRow).catch(() => {});
    }

    const [[fetched]] = await conn.query(
      `SELECT id, nama, email, role, posisi, is_active, created_at, updated_at
       FROM users WHERE id = ? LIMIT 1`,
      [createdId]
    );

    await conn.commit();

    await logActivity(db, {
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'USER_CREATED',
      entityType: 'users',
      entityId: createdId,
      details: {
        nama,
        email,
        role: normalizedRole,
        posisi: resolvedPosisi,
        is_active: isActive,
      },
      ipAddress: req.ip,
    });

    return res.status(201).json({
      message: `Akun pengguna ${nama} berhasil dibuat.`,
      data: {
        id: fetched.id,
        nama: fetched.nama,
        email: fetched.email,
        role: normalizedRole,
        posisi: resolvedPosisi,
        posisi_label:
          normalizedRole === 'super_admin' ? 'Super Admin' : getPosisiDisplayLabel(resolvedPosisi),
        is_active: Number(fetched.is_active) !== 0,
        created_at: fetched.created_at,
        updated_at: fetched.updated_at,
        memberships: [],
      },
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('SuperAdmin createUser error:', err);
    return res.status(500).json({ message: 'Gagal membuat akun pengguna.' });
  } finally {
    conn.release();
  }
}

async function updateUser(req, res) {
  const targetUserId = Number(req.params.id);
  if (!targetUserId) {
    return res.status(400).json({ message: 'ID pengguna tidak valid.' });
  }

  const rawNama = req.body?.nama !== undefined ? String(req.body.nama).trim() : undefined;
  const rawEmail = req.body?.email !== undefined ? String(req.body.email).trim().toLowerCase() : undefined;
  const rawPassword = req.body?.password !== undefined ? String(req.body.password) : undefined;
  const rawRole = req.body?.role !== undefined ? String(req.body.role).trim() : undefined;
  const rawPosisi = req.body?.posisi !== undefined ? req.body.posisi : undefined;
  const nextActive = req.body?.is_active !== undefined ? Boolean(req.body.is_active) : undefined;

  if (rawNama !== undefined && rawNama.length < 2) {
    return res.status(400).json({ field: 'nama', message: 'Nama lengkap minimal 2 karakter.' });
  }
  if (rawEmail !== undefined && (!rawEmail || !EMAIL_REGEX.test(rawEmail))) {
    return res.status(400).json({ field: 'email', message: 'Format email tidak valid.' });
  }
  if (rawPassword !== undefined && rawPassword !== '') {
    const pwCheck = validatePasswordStrength(rawPassword, { isUpdate: true });
    if (!pwCheck.valid) {
      return res.status(400).json({ field: 'password', message: pwCheck.message });
    }
  }

  let nextSystemRole = undefined;
  if (rawRole !== undefined) {
    const normalizedRole = normalizeSystemRole(rawRole);
    if (!['user', 'super_admin'].includes(normalizedRole)) {
      return res.status(400).json({
        field: 'role',
        message: 'Role sistem tidak valid. Hanya menerima "super_admin" atau "user".',
      });
    }
    nextSystemRole = normalizedRole;
  }

  if (targetUserId === Number(req.user.id) && nextActive === false) {
    return res.status(400).json({ message: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
  }
  if (
    targetUserId === Number(req.user.id) &&
    nextSystemRole !== undefined &&
    nextSystemRole !== 'super_admin'
  ) {
    return res.status(400).json({ message: 'Anda tidak dapat menurunkan role Super Admin milik Anda sendiri.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      `SELECT id, nama, email, role, posisi, is_active, deleted_at,
              COALESCE(token_version, 1) AS token_version
       FROM users WHERE id = ? LIMIT 1 FOR UPDATE`,
      [targetUserId]
    );
    if (!existingRows.length || existingRows[0].deleted_at) {
      await conn.rollback();
      return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });
    }

    const targetUser = existingRows[0];
    const currentSysRole = normalizeSystemRole(targetUser.role) === 'super_admin' ? 'super_admin' : 'user';
    const resultingSysRole = nextSystemRole || currentSysRole;

    const isDemotingOrDisabling =
      currentSysRole === 'super_admin' &&
      ((nextSystemRole && nextSystemRole !== 'super_admin') || nextActive === false);

    if (isDemotingOrDisabling) {
      const [[saCount]] = await conn.query(
        `SELECT COUNT(*) AS cnt
         FROM users
         WHERE LOWER(REPLACE(TRIM(role), ' ', '_')) IN ('superadmin', 'super_admin')
           AND is_active = 1
           AND deleted_at IS NULL`
      );
      if (Number(saCount?.cnt || 0) <= 1) {
        await conn.rollback();
        return res.status(400).json({
          message: 'Tidak dapat menurunkan atau menonaktifkan Super Admin terakhir yang aktif.',
        });
      }
    }

    if (rawEmail !== undefined && rawEmail !== String(targetUser.email || '').toLowerCase()) {
      const [dupRows] = await conn.query(
        'SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id <> ? LIMIT 1',
        [rawEmail, targetUserId]
      );
      if (dupRows.length > 0) {
        await conn.rollback();
        return res.status(409).json({
          field: 'email',
          message: 'Email baru sudah digunakan oleh akun pengguna lain.',
        });
      }
    }

    let resolvedPosisi = undefined;
    if (resultingSysRole === 'super_admin') {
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

    if (rawNama !== undefined) {
      updates.push('nama = ?');
      values.push(rawNama);
    }
    if (rawEmail !== undefined) {
      updates.push('email = ?');
      values.push(rawEmail);
    }
    if (rawPassword !== undefined && rawPassword !== '') {
      const hashed = await bcrypt.hash(rawPassword, 10);
      updates.push('password = ?');
      values.push(hashed);
    }
    if (nextSystemRole !== undefined) {
      updates.push('role = ?');
      values.push(nextSystemRole);
    }
    if (resolvedPosisi !== undefined) {
      updates.push('posisi = ?');
      values.push(resolvedPosisi);
    }
    if (nextActive !== undefined) {
      updates.push('is_active = ?');
      values.push(nextActive ? 1 : 0);
    }

    if (!updates.length) {
      await conn.rollback();
      return res.status(400).json({ message: 'Tidak ada perubahan data yang dikirim.' });
    }

    updates.push('token_version = COALESCE(token_version, 1) + 1');
    values.push(targetUserId);

    await conn.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values);

    await conn
      .query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [
        targetUserId,
      ])
      .catch(() => {});

    await syncUserProjectMemberships(conn, targetUserId, resultingSysRole, resolvedPosisi, null);

    const [updatedRows] = await conn.query(
      `SELECT id, nama, email, role, posisi, is_active, created_at, updated_at,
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
      action: 'USER_UPDATED',
      entityType: 'users',
      entityId: targetUserId,
      details: {
        nama: updatedRow.nama,
        email: updatedRow.email,
        role: finalRole,
        posisi: finalPosisi,
        is_active: Number(updatedRow.is_active) !== 0,
      },
      ipAddress: req.ip,
    });

    return res.json({
      message: `Data pengguna ${updatedRow.nama} berhasil diperbarui.`,
      data: {
        id: updatedRow.id,
        nama: updatedRow.nama,
        email: updatedRow.email,
        role: finalRole,
        posisi: finalPosisi,
        posisi_label: finalRole === 'super_admin' ? 'Super Admin' : getPosisiDisplayLabel(finalPosisi),
        is_active: Number(updatedRow.is_active) !== 0,
        created_at: updatedRow.created_at,
        updated_at: updatedRow.updated_at,
        token_version: Number(updatedRow.token_version || 1),
      },
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('SuperAdmin updateUser error:', err);
    return res.status(500).json({ message: 'Gagal memperbarui data pengguna.' });
  } finally {
    conn.release();
  }
}

async function getUserRelations(req, res) {
  const targetUserId = Number(req.params.id);
  if (!targetUserId) {
    return res.status(400).json({ message: 'ID pengguna tidak valid.' });
  }

  try {
    const [rows] = await db.query(
      'SELECT id, nama, email, role, posisi, is_active, deleted_at FROM users WHERE id = ? LIMIT 1',
      [targetUserId]
    );
    if (!rows.length || rows[0].deleted_at) {
      return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });
    }

    const relations = await inspectUserRelations(db, rows[0]);
    return res.json({
      data: {
        user: {
          id: rows[0].id,
          nama: rows[0].nama,
          email: rows[0].email,
          role: normalizeSystemRole(rows[0].role),
          posisi: normalizePosisi(rows[0].posisi),
        },
        relations,
        recommended_mode: relations.total > 0 ? 'soft_delete' : 'hard_delete',
      },
    });
  } catch (err) {
    console.error('SuperAdmin getUserRelations error:', err);
    return res.status(500).json({ message: 'Gagal memeriksa relasi pengguna.' });
  }
}

async function deleteUser(req, res) {
  const targetUserId = Number(req.params.id);
  const requestedMode = String(req.query?.mode || req.body?.mode || '').trim().toLowerCase();

  if (!targetUserId) {
    return res.status(400).json({ message: 'ID pengguna tidak valid.' });
  }
  if (targetUserId === Number(req.user.id)) {
    return res.status(400).json({ message: 'Anda tidak dapat menghapus akun Anda sendiri.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      'SELECT id, nama, email, role, posisi, is_active, deleted_at FROM users WHERE id = ? LIMIT 1 FOR UPDATE',
      [targetUserId]
    );
    if (!rows.length || rows[0].deleted_at) {
      await conn.rollback();
      return res.status(404).json({ message: 'Pengguna tidak ditemukan atau sudah dihapus.' });
    }

    const targetUser = rows[0];
    const sysRole = normalizeSystemRole(targetUser.role);
    if (sysRole === 'super_admin' && Number(targetUser.is_active) !== 0) {
      const [[saCount]] = await conn.query(
        `SELECT COUNT(*) AS cnt
         FROM users
         WHERE LOWER(REPLACE(TRIM(role), ' ', '_')) IN ('superadmin', 'super_admin')
           AND is_active = 1
           AND deleted_at IS NULL`
      );
      if (Number(saCount?.cnt || 0) <= 1) {
        await conn.rollback();
        return res.status(400).json({
          message: 'Tidak dapat menghapus Super Admin terakhir yang aktif.',
        });
      }
    }

    const relations = await inspectUserRelations(conn, targetUser);
    const useSoftDelete = relations.total > 0 || requestedMode === 'soft';

    await conn
      .query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [
        targetUserId,
      ])
      .catch(() => {});

    if (useSoftDelete) {
      await conn.query(
        `UPDATE users
         SET deleted_at = NOW(), is_active = 0, token_version = COALESCE(token_version, 1) + 1
         WHERE id = ?`,
        [targetUserId]
      );
      await conn
        .query(`UPDATE project_members SET status = 'inactive' WHERE user_id = ?`, [targetUserId])
        .catch(() => {});
      await conn
        .query(`UPDATE proyek_anggota SET status = 'inactive' WHERE user_id = ?`, [targetUserId])
        .catch(() => {});
      await conn
        .query(
          `UPDATE project_invitations
           SET status = 'Cancelled', cancelled_at = NOW()
           WHERE status = 'Pending' AND (invited_user_id = ? OR LOWER(invited_email) = LOWER(?))`,
          [targetUserId, targetUser.email]
        )
        .catch(() => {});

      await conn.commit();

      await logActivity(db, {
        actorUserId: req.user.id,
        actorRole: req.user.role,
        action: 'USER_SOFT_DELETED',
        entityType: 'users',
        entityId: targetUserId,
        details: {
          nama: targetUser.nama,
          email: targetUser.email,
          relations_total: relations.total,
        },
        ipAddress: req.ip,
      });

      return res.json({
        message: `Akun ${targetUser.nama} memiliki ${relations.total} relasi data dan dinonaktifkan melalui soft delete agar riwayat tetap terjaga.`,
        mode: 'soft_delete',
        data: { id: targetUserId, relations },
      });
    }

    await conn.query('DELETE FROM notifications WHERE user_id = ?', [targetUserId]).catch(() => {});
    await conn.query('DELETE FROM refresh_tokens WHERE user_id = ?', [targetUserId]).catch(() => {});
    await conn.query('DELETE FROM users WHERE id = ?', [targetUserId]);

    await conn.commit();

    await logActivity(db, {
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'USER_DELETED',
      entityType: 'users',
      entityId: targetUserId,
      details: {
        nama: targetUser.nama,
        email: targetUser.email,
      },
      ipAddress: req.ip,
    });

    return res.json({
      message: `Akun ${targetUser.nama} berhasil dihapus permanen.`,
      mode: 'hard_delete',
      data: { id: targetUserId, relations },
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('SuperAdmin deleteUser error:', err);
    return res.status(500).json({ message: 'Gagal menghapus akun pengguna.' });
  } finally {
    conn.release();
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
      `SELECT id, nama, email, role, posisi, is_active, deleted_at,
              COALESCE(token_version, 1) AS token_version
       FROM users WHERE id = ? LIMIT 1 FOR UPDATE`,
      [targetUserId]
    );
    if (!existingRows.length || existingRows[0].deleted_at) {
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
           AND is_active = 1
           AND deleted_at IS NULL`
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
    await syncUserProjectMemberships(conn, targetUserId, resultingSysRole, resolvedPosisi, projectId);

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
       WHERE p.deleted_at IS NULL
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
  createUser,
  updateUser,
  updateUserRole,
  getUserRelations,
  deleteUser,
  getAllProjects,
  getInvitations,
  reviewInvitationRequest,
  getPermissionsMatrix,
  updateRolePermissions,
  getWebsiteContents,
  updateWebsiteContent,
  getActivityLogs,
};