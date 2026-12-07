const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const {
  REFRESH_COOKIE_NAME,
  getJwtSecret,
  getRefreshCookieOptions,
  hashToken,
} = require('../config/auth');
const {
  getPermissionsForRole,
  normalizeSystemRole,
  normalizePosisi,
  getPosisiDisplayLabel,
  PERMISSION_CATALOG,
} = require('../config/permissionCatalog');
const {
  buildAccessToken,
  buildRefreshToken,
  verifyRefreshToken,
} = require('../services/tokenService');
const {
  validateInvitationToken,
  listPendingInvitationsForUser,
  linkPendingInvitationsToNewUser,
  logActivity,
} = require('../services/invitationService');
const { validatePasswordStrength } = require('../utils/passwordValidation');

function extractBearerToken(req) {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim() || null;
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  return String(req.ip || '').slice(0, 64);
}

async function getUserProjectMemberships(userId, email = '') {
  const [rows] = await db.query(
    `SELECT pm.project_id, pm.role_code, pm.status, p.nama_proyek, p.lokasi, p.status AS status_proyek
     FROM project_members pm
     INNER JOIN proyek p ON p.id = pm.project_id
     WHERE pm.user_id = ?
       AND pm.status = 'active'
       AND p.deleted_at IS NULL
       AND COALESCE(p.is_archived, 0) = 0
     ORDER BY pm.project_id ASC`,
    [userId]
  );

  if (rows.length > 0) return rows;

  const [legacyRows] = await db.query(
    `SELECT pa.proyek_id AS project_id, pa.role_proyek AS role_code, pa.status,
            p.nama_proyek, p.lokasi, p.status AS status_proyek
     FROM proyek_anggota pa
     INNER JOIN proyek p ON p.id = pa.proyek_id
     WHERE (pa.user_id = ? OR LOWER(pa.email) = LOWER(?))
       AND pa.status IN ('active', 'accepted')
       AND p.deleted_at IS NULL
       AND COALESCE(p.is_archived, 0) = 0
     ORDER BY pa.proyek_id ASC`,
    [userId, email || '']
  );
  return legacyRows;
}

async function buildEnrichedUserContext(userRow, preferredProjectId = null) {
  const systemRole = normalizeSystemRole(userRow.role);
  const isSuper = systemRole === 'super_admin';
  const fullPerms = Object.fromEntries(PERMISSION_CATALOG.map((p) => [p.key, true]));

  if (isSuper) {
    // Untuk super_admin, posisi tidak perlu dicek (selalu null)
    return {
      id: userRow.id,
      nama: userRow.nama,
      email: userRow.email,
      no_telepon: userRow.no_telepon || '',
      avatar: userRow.avatar || null,
      role: 'super_admin',
      posisi: null,
      posisi_label: 'Super Admin',
      token_version: Number(userRow.token_version || 1),
      active_project_id: null,
      has_projects: false,
      permissions: fullPerms,
      is_active: Number(userRow.is_active) !== 0,
      memberships: [],
    };
  }

  const rawMemberships = await getUserProjectMemberships(userRow.id, userRow.email);
  const rolePermCache = new Map();
  const memberships = [];

  for (const m of rawMemberships) {
    const posisiCode = normalizePosisi(m.role_code || userRow.posisi) || 'staff_proyek';
    if (!rolePermCache.has(posisiCode)) {
      rolePermCache.set(posisiCode, await getPermissionsForRole(posisiCode));
    }
    memberships.push({
      ...m,
      posisi: posisiCode,
      role_code: getPosisiDisplayLabel(posisiCode),
      permissions: rolePermCache.get(posisiCode),
    });
  }

  const activeMembership =
    (preferredProjectId
      ? memberships.find((m) => Number(m.project_id) === Number(preferredProjectId))
      : null) ||
    memberships[0] ||
    null;

  // Acuan utama posisi diambil langsung dari users.posisi terbaru di database (fallback ke activeMembership bila users.posisi kosong)
  const dbPosisi = normalizePosisi(userRow.posisi);
  const resolvedPosisi = dbPosisi || normalizePosisi(activeMembership?.posisi || null);
  const activePermissions = resolvedPosisi ? await getPermissionsForRole(resolvedPosisi) : {};

  return {
    id: userRow.id,
    nama: userRow.nama,
    email: userRow.email,
    no_telepon: userRow.no_telepon || '',
    avatar: userRow.avatar || null,
    role: systemRole === 'user' ? 'user' : systemRole,
    posisi: resolvedPosisi,
    posisi_label: getPosisiDisplayLabel(resolvedPosisi),
    token_version: Number(userRow.token_version || 1),
    active_project_id: activeMembership?.project_id || null,
    has_projects: memberships.length > 0,
    permissions: activePermissions,
    is_active: Number(userRow.is_active) !== 0,
    memberships,
  };
}

async function issueAuthSession(req, res, userRow, statusCode = 200, extraPayload = {}) {
  const user = await buildEnrichedUserContext(userRow, extraPayload.preferredProjectId || null);
  const pendingInvitations =
    user.role === 'super_admin' ? [] : await listPendingInvitationsForUser(userRow);

  const { accessToken, expiresIn, expiresAt } = buildAccessToken(user);
  const { refreshToken, tokenHash, expiresAtDate } = buildRefreshToken(user);

  await db.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, user_agent, ip_address)
     VALUES (?, ?, ?, ?, ?)`,
    [
      user.id,
      tokenHash,
      expiresAtDate,
      String(req.headers['user-agent'] || '').slice(0, 255),
      getClientIp(req),
    ]
  );

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions(req));

  return res.status(statusCode).json({
    ...(extraPayload.extraFields || {}),
    message: extraPayload.message || 'Autentikasi berhasil.',
    accessToken,
    token: accessToken,
    expiresIn,
    expiresAt,
    user: {
      ...user,
      pending_invitations: pendingInvitations,
    },
    pending_invitations: pendingInvitations,
    ...(extraPayload.data ? { data: extraPayload.data } : {}),
  });
}

async function login(req, res) {
  const identifier = String(
    req.body?.identifier ?? req.body?.email ?? req.body?.nama ?? ''
  ).trim();
  const password = String(req.body?.password ?? '');
  const inviteToken = String(req.body?.invite_token ?? req.body?.token ?? '').trim();

  if (!identifier || !password) {
    return res.status(400).json({
      message: 'Nama/email dan password wajib diisi.',
    });
  }

  try {
    const [rows] = await db.query(
      `SELECT id, nama, email, no_telepon, avatar, password, posisi, role, is_active, deleted_at,
              COALESCE(token_version, 1) AS token_version
       FROM users
       WHERE LOWER(email) = LOWER(?) OR LOWER(nama) = LOWER(?)
       ORDER BY CASE WHEN LOWER(email) = LOWER(?) THEN 0 ELSE 1 END
       LIMIT 1`,
      [identifier, identifier, identifier]
    );

    if (!rows || rows.length === 0) {
      return res.status(401).json({
        message: 'Akun tidak ditemukan atau kredensial tidak valid.',
      });
    }

    const userRow = rows[0];
    if (userRow.deleted_at) {
      return res.status(403).json({
        message: 'Akun Anda telah dihapus atau dinonaktifkan permanen oleh Super Admin.',
      });
    }
    if (Number(userRow.is_active) === 0) {
      return res.status(403).json({
        message: 'Akun Anda sedang dinonaktifkan.',
      });
    }

    const isPasswordValid = await bcrypt.compare(password, String(userRow.password || ''));
    if (!isPasswordValid) {
      return res.status(401).json({
        message: 'Password tidak sesuai.',
      });
    }

    if (inviteToken) {
      try {
        const validated = await validateInvitationToken(inviteToken, userRow.email);
        if (validated?.invitation?.id) {
          await db.query(
            `UPDATE project_invitations
             SET invited_user_id = ?
             WHERE id = ? AND status = 'Pending'`,
            [userRow.id, validated.invitation.id]
          );
        }
      } catch (invErr) {
        // Jika undangan sudah diterima sebelumnya, tetap izinkan login; jika error lain saat token eksplisit dipakai, laporkan bila email tidak cocok
        if (invErr.status === 400) {
          throw invErr;
        }
      }
    }

    await linkPendingInvitationsToNewUser(db, userRow).catch(() => {});

    await logActivity(db, {
      actorUserId: userRow.id,
      actorRole: userRow.role || userRow.posisi,
      action: 'USER_LOGIN',
      entityType: 'users',
      entityId: userRow.id,
      ipAddress: getClientIp(req),
    });

    return issueAuthSession(req, res, userRow, 200, { message: 'Login berhasil.' });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error('Login error:', err);
    return res.status(500).json({
      message: 'Terjadi kesalahan pada server saat login.',
    });
  }
}

async function verifyInvite(req, res) {
  const token = String(req.query?.token ?? req.body?.token ?? '').trim();
  const email = String(req.query?.email ?? req.body?.email ?? '').trim();

  try {
    const validated = await validateInvitationToken(token, email);
    return res.json({
      valid: true,
      invited_email: validated.invitation.invited_email,
      project_id: validated.invitation.project_id,
      nama_proyek: validated.projectName,
      invited_by_nama: validated.inviterName,
      role_code: validated.finalRole,
      expires_at: validated.invitation.expires_at,
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      valid: false,
      message: err.message,
    });
  }
}

async function register(req, res) {
  // Cegah eskalasi role/posisi dari input registrasi publik
  if (req.body?.role !== undefined || req.body?.posisi !== undefined) {
    return res.status(400).json({
      message: 'Penetapan role tidak diperbolehkan pada halaman registrasi.',
    });
  }

  const nama = String(req.body?.nama ?? req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const confirmPassword =
    req.body?.confirmPassword !== undefined ? String(req.body.confirmPassword) : password;

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!nama || !email || !password) {
    return res.status(400).json({
      message: 'Nama lengkap, email, dan password wajib diisi.',
    });
  }

  if (!emailRegex.test(email)) {
    return res.status(400).json({
      message: 'Format email tidak valid.',
    });
  }

  const passwordCheck = validatePasswordStrength(password);
  if (!passwordCheck.valid) {
    return res.status(400).json({
      message: passwordCheck.message,
    });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({
      message: 'Konfirmasi password tidak cocok.',
    });
  }

  try {
    const [existingRows] = await db.query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1',
      [email]
    );

    if (existingRows && existingRows.length > 0) {
      return res.status(409).json({
        message: 'Email sudah terdaftar. Silakan login menggunakan akun yang ada.',
        code: 'EMAIL_ALREADY_REGISTERED',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const conn = await db.getConnection();
    let createdUserRow;
    let linkedInvitations = [];
    try {
      await conn.beginTransaction();
      const [insertResult] = await conn.query(
        `INSERT INTO users (nama, email, password, posisi, role, is_active)
         VALUES (?, ?, ?, NULL, 'user', 1)`,
        [nama, email, hashedPassword]
      );

      createdUserRow = {
        id: insertResult.insertId,
        nama,
        email,
        posisi: null,
        role: 'user',
        is_active: 1,
      };

      linkedInvitations = await linkPendingInvitationsToNewUser(conn, createdUserRow);
      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    await logActivity(db, {
      actorUserId: createdUserRow.id,
      actorRole: 'user',
      action: 'USER_REGISTERED',
      entityType: 'users',
      entityId: createdUserRow.id,
      details: { email, pending_invitations_linked: linkedInvitations.length },
      ipAddress: getClientIp(req),
    });

    return issueAuthSession(req, res, createdUserRow, 201, {
      message:
        linkedInvitations.length > 0
          ? 'Registrasi berhasil. Terdapat undangan proyek yang menunggu konfirmasi Anda.'
          : 'Registrasi akun berhasil. Silakan tunggu undangan proyek dari Project Manager.',
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error('Register error:', err);
    return res.status(500).json({
      message: 'Terjadi kesalahan pada server saat registrasi.',
    });
  }
}

async function refresh(req, res) {
  const rawRefreshToken =
    req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken || '';

  if (!rawRefreshToken) {
    return res.status(401).json({
      message: 'Refresh token tidak ditemukan.',
    });
  }

  try {
    const decoded = verifyRefreshToken(rawRefreshToken);
    const currentHash = hashToken(rawRefreshToken);

    const [tokenRows] = await db.query(
      `SELECT id, user_id, expires_at, revoked_at
       FROM refresh_tokens
       WHERE token_hash = ?
       LIMIT 1`,
      [currentHash]
    );

    const tokenRecord = tokenRows?.[0];
    if (!tokenRecord || tokenRecord.revoked_at) {
      return res.status(401).json({
        message: 'Refresh token tidak valid atau sudah dicabut.',
      });
    }

    if (new Date(tokenRecord.expires_at).getTime() <= Date.now()) {
      return res.status(401).json({
        message: 'Refresh token sudah kedaluwarsa.',
      });
    }

    const userId = decoded?.id || tokenRecord.user_id;
    const [userRows] = await db.query(
      `SELECT id, nama, email, no_telepon, avatar, posisi, role, is_active, deleted_at,
              COALESCE(token_version, 1) AS token_version
       FROM users WHERE id = ? LIMIT 1`,
      [userId]
    );

    const userRow = userRows?.[0];
    if (!userRow || userRow.deleted_at || Number(userRow.is_active) === 0) {
      return res.status(401).json({
        message: 'Pengguna tidak ditemukan atau tidak aktif.',
      });
    }

    if (
      decoded?.token_version !== undefined &&
      Number(decoded.token_version) !== Number(userRow.token_version || 1)
    ) {
      await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?', [
        tokenRecord.id,
      ]);
      return res.status(401).json({
        message: 'Sesi telah diperbarui karena perubahan role atau posisi. Silakan login kembali.',
        code: 'SESSION_INVALIDATED',
      });
    }

    await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?', [
      tokenRecord.id,
    ]);

    return issueAuthSession(req, res, userRow, 200, {
      message: 'Token berhasil diperbarui.',
    });
  } catch (err) {
    console.error('Refresh token error:', err);
    return res.status(401).json({
      message: 'Refresh token tidak valid atau kedaluwarsa.',
    });
  }
}

async function logout(req, res) {
  const rawRefreshToken =
    req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken || '';

  try {
    if (rawRefreshToken) {
      const tokenHash = hashToken(rawRefreshToken);
      await db.query(
        'UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = ? AND revoked_at IS NULL',
        [tokenHash]
      );
    }

    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions(req));
    return res.json({ message: 'Logout berhasil.' });
  } catch (err) {
    console.error('Logout error:', err);
    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions(req));
    return res.status(500).json({ message: 'Terjadi kesalahan saat logout.' });
  }
}

async function getProfile(req, res) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ message: 'Token autentikasi tidak disertakan.' });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const [rows] = await db.query(
      `SELECT id, nama, email, no_telepon, avatar, posisi, role, is_active, deleted_at,
              COALESCE(token_version, 1) AS token_version, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [decoded.id]
    );

    const profile = rows?.[0];
    if (!profile || profile.deleted_at) {
      return res.status(404).json({ message: 'Profil pengguna tidak ditemukan.' });
    }

    if (Number(profile.is_active) === 0) {
      return res.status(403).json({
        message: 'Akun Anda sedang dinonaktifkan.',
        code: 'ACCOUNT_INACTIVE',
      });
    }

    const dbTokenVersion = Number(profile.token_version || 1);
    if (
      decoded?.token_version !== undefined &&
      Number(decoded.token_version) !== dbTokenVersion
    ) {
      return res.status(401).json({
        message: 'Sesi Anda telah diperbarui karena perubahan role/posisi. Silakan login kembali.',
        code: 'SESSION_INVALIDATED',
      });
    }

    const dbRole = normalizeSystemRole(profile.role);
    const dbPosisi = dbRole === 'super_admin' ? null : normalizePosisi(profile.posisi);

    if (
      decoded?.role !== undefined &&
      normalizeSystemRole(decoded.role) !== dbRole
    ) {
      return res.status(401).json({
        message: 'Role akun Anda telah berubah. Silakan login kembali.',
        code: 'SESSION_INVALIDATED',
      });
    }

    if (
      dbRole === 'user' &&
      decoded?.posisi !== undefined &&
      normalizePosisi(decoded.posisi) !== dbPosisi
    ) {
      return res.status(401).json({
        message: 'Posisi Anda telah diubah oleh Super Admin. Silakan login kembali.',
        code: 'SESSION_INVALIDATED',
      });
    }

    const userContext = await buildEnrichedUserContext(profile);
    const pendingInvitations =
      userContext.role === 'super_admin'
        ? []
        : await listPendingInvitationsForUser(profile);

    return res.json({
      user: {
        ...userContext,
        pending_invitations: pendingInvitations,
        created_at: profile.created_at,
      },
    });
  } catch (err) {
    return res.status(401).json({
      message: 'Token tidak valid atau sudah kedaluwarsa.',
    });
  }
}

async function updateProfile(req, res) {
  const authenticatedUserId = Number(req.user?.id);
  if (!authenticatedUserId) {
    return res.status(401).json({ message: 'Pengguna belum terautentikasi.' });
  }

  // Tolak upaya pengeditan akun pengguna lain melalui payload user_id / id
  const requestedBodyUserId = req.body?.user_id ?? req.body?.id;
  if (
    requestedBodyUserId !== undefined &&
    requestedBodyUserId !== null &&
    String(requestedBodyUserId).trim() !== '' &&
    Number(requestedBodyUserId) !== authenticatedUserId
  ) {
    return res.status(403).json({
      message: 'Akses ditolak. Anda hanya dapat mengubah profil akun Anda sendiri.',
    });
  }

  const nama = String(req.body?.nama ?? '').trim();
  const noTeleponRaw =
    req.body?.no_telepon !== undefined && req.body?.no_telepon !== null
      ? String(req.body.no_telepon).trim()
      : null;
  const avatarInput = req.body?.avatar;

  const currentPassword = String(
    req.body?.current_password ?? req.body?.password_lama ?? ''
  );
  const newPassword = String(
    req.body?.new_password ?? req.body?.password_baru ?? req.body?.password ?? ''
  );
  const confirmPassword =
    req.body?.confirm_password !== undefined
      ? String(req.body.confirm_password)
      : newPassword;

  if (!nama || nama.length < 2 || nama.length > 100) {
    return res.status(400).json({
      message: 'Nama lengkap wajib diisi (2–100 karakter).',
    });
  }

  if (noTeleponRaw) {
    if (noTeleponRaw.length < 7 || noTeleponRaw.length > 25 || !/^[0-9+\-\s()]+$/.test(noTeleponRaw)) {
      return res.status(400).json({
        message: 'Format nomor telepon tidak valid (7–25 digit/simbol telepon).',
      });
    }
  }

  let validatedAvatar;
  if (avatarInput !== undefined) {
    if (avatarInput === null || String(avatarInput).trim() === '') {
      validatedAvatar = null;
    } else {
      const avatarStr = String(avatarInput).trim();
      if (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(avatarStr)) {
        return res.status(400).json({
          message: 'Format foto profil tidak valid. Gunakan gambar PNG, JPG, atau WebP.',
        });
      }
      if (avatarStr.length > 3 * 1024 * 1024) {
        return res.status(400).json({
          message: 'Ukuran foto profil terlalu besar (maksimal sekitar 2 MB).',
        });
      }
      validatedAvatar = avatarStr;
    }
  }

  if (newPassword) {
    if (!currentPassword) {
      return res.status(400).json({
        message: 'Password saat ini wajib diisi untuk mengganti password.',
      });
    }
    const newPwCheck = validatePasswordStrength(newPassword, { isUpdate: true });
    if (!newPwCheck.valid) {
      return res.status(400).json({
        message: newPwCheck.message,
      });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        message: 'Konfirmasi password baru tidak cocok.',
      });
    }
  }

  try {
    const [rows] = await db.query(
      `SELECT id, nama, email, no_telepon, avatar, password, posisi, role, is_active, deleted_at,
              COALESCE(token_version, 1) AS token_version, created_at
       FROM users
       WHERE id = ? AND deleted_at IS NULL
       LIMIT 1`,
      [authenticatedUserId]
    );

    const existing = rows?.[0];
    if (!existing) {
      return res.status(404).json({ message: 'Akun pengguna tidak ditemukan.' });
    }

    let nextHashedPassword = null;
    if (newPassword) {
      const isCurrentValid = await bcrypt.compare(currentPassword, String(existing.password || ''));
      if (!isCurrentValid) {
        return res.status(400).json({
          message: 'Password saat ini tidak sesuai.',
        });
      }
      nextHashedPassword = await bcrypt.hash(newPassword, 10);
    }

    const updateFields = ['nama = ?', 'no_telepon = ?'];
    const updateValues = [nama, noTeleponRaw || null];

    if (validatedAvatar !== undefined) {
      updateFields.push('avatar = ?');
      updateValues.push(validatedAvatar);
    }
    if (nextHashedPassword) {
      updateFields.push('password = ?');
      updateValues.push(nextHashedPassword);
    }

    updateValues.push(authenticatedUserId);
    await db.query(`UPDATE users SET ${updateFields.join(', ')} WHERE id = ?`, updateValues);

    const [freshRows] = await db.query(
      `SELECT id, nama, email, no_telepon, avatar, posisi, role, is_active, deleted_at,
              COALESCE(token_version, 1) AS token_version, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [authenticatedUserId]
    );
    const freshUserRow = freshRows[0];
    const enrichedUser = await buildEnrichedUserContext(freshUserRow);
    const pendingInvitations =
      enrichedUser.role === 'super_admin'
        ? []
        : await listPendingInvitationsForUser(freshUserRow);

    await logActivity(db, {
      actorUserId: authenticatedUserId,
      actorRole: enrichedUser.role,
      action: 'PROFILE_UPDATED',
      entityType: 'users',
      entityId: authenticatedUserId,
      details: {
        updated_fields: [
          'nama',
          ...(noTeleponRaw !== undefined ? ['no_telepon'] : []),
          ...(validatedAvatar !== undefined ? ['avatar'] : []),
          ...(nextHashedPassword ? ['password'] : []),
        ],
      },
      ipAddress: getClientIp(req),
    });

    return res.json({
      message: nextHashedPassword
        ? 'Profil dan password Anda berhasil diperbarui.'
        : 'Profil Anda berhasil diperbarui.',
      user: {
        ...enrichedUser,
        pending_invitations: pendingInvitations,
        created_at: freshUserRow.created_at,
      },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'Nama pengguna sudah digunakan oleh akun lain.',
      });
    }
    console.error('Update profile error:', err);
    return res.status(500).json({
      message: 'Gagal memperbarui profil pengguna.',
    });
  }
}

module.exports = {
  login,
  register,
  verifyInvite,
  refresh,
  logout,
  getProfile,
  updateProfile,
  buildEnrichedUserContext,
  issueAuthSession,
};