const db = require('../config/db');
const { isSuperAdminRole } = require('../middleware/authMiddleware');
const { normalizePosisi } = require('../config/permissionCatalog');
const { assertPmOwnsProject, expireStaleInvitations } = require('../services/invitationService');

let cachedHasDeletedAt = null;
let cachedHasProyekAnggota = null;

async function checkUsersDeletedAtColumn() {
  if (cachedHasDeletedAt === true) return true;
  try {
    const [[row]] = await db.query(
      `SELECT COUNT(*) AS cnt
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'users'
         AND COLUMN_NAME = 'deleted_at'`
    );
    cachedHasDeletedAt = Number(row?.cnt || 0) > 0;
    return cachedHasDeletedAt;
  } catch {
    return false;
  }
}

async function checkProyekAnggotaTable() {
  if (cachedHasProyekAnggota !== null) return cachedHasProyekAnggota;
  try {
    const [[row]] = await db.query(
      `SELECT COUNT(*) AS cnt
       FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'proyek_anggota'`
    );
    cachedHasProyekAnggota = Number(row?.cnt || 0) > 0;
    return cachedHasProyekAnggota;
  } catch {
    return false;
  }
}

function escapeLikePattern(value) {
  return String(value || '').replace(/[!%_]/g, '!$&');
}

/**
 * GET /api/users/search?q=...&project_id=...&limit=10&page=1
 * Pencarian akun terdaftar yang belum menjadi anggota / belum memiliki undangan Pending
 * pada proyek terkait oleh Project Manager yang berwenang atau Super Admin.
 */
async function searchUsers(req, res) {
  const q = String(req.query?.q ?? req.query?.query ?? '').trim();
  const projectIdRaw = req.query?.project_id ?? req.query?.proyek_id ?? '';
  const hasProjectParam = String(projectIdRaw).trim() !== '';
  const projectId = hasProjectParam ? Number(projectIdRaw) : null;

  if (hasProjectParam && (!Number.isInteger(projectId) || projectId <= 0)) {
    return res.status(400).json({
      success: false,
      message: 'Parameter project_id tidak valid.',
    });
  }

  const limit = Math.trunc(Math.min(Math.max(Number(req.query?.limit) || 10, 1), 20));
  const page = Math.trunc(Math.max(Number(req.query?.page) || 1, 1));
  const offset = (page - 1) * limit;

  try {
    if (projectId) {
      await assertPmOwnsProject(req.user, projectId);
    } else if (
      !isSuperAdminRole(req.user?.role) &&
      normalizePosisi(req.user?.posisi) !== 'project_manager'
    ) {
      return res.status(403).json({
        success: false,
        message: 'Hanya Project Manager atau Super Admin yang dapat mencari daftar pengguna untuk undangan.',
      });
    }

    if (q.length < 1) {
      return res.json({
        success: true,
        data: [],
        pagination: { total: 0, page, limit, total_pages: 1 },
      });
    }

    const [hasDeletedAt, hasProyekAnggota] = await Promise.all([
      checkUsersDeletedAtColumn(),
      projectId ? checkProyekAnggotaTable() : Promise.resolve(false),
    ]);

    if (projectId) {
      await expireStaleInvitations(db);
    }

    const escaped = `%${escapeLikePattern(q)}%`;
    const prefixEscaped = `${escapeLikePattern(q)}%`;

    const conditions = [
      'u.is_active = 1',
      'u.id <> ?',
      "LOWER(REPLACE(TRIM(u.role), ' ', '_')) = 'user'",
      "(LOWER(u.nama) LIKE LOWER(?) ESCAPE '!' OR LOWER(u.email) LIKE LOWER(?) ESCAPE '!')",
    ];
    const filterParams = [Number(req.user.id), escaped, escaped];

    if (hasDeletedAt) {
      conditions.unshift('u.deleted_at IS NULL');
    }

    if (projectId) {
      conditions.push(
        `NOT EXISTS (
          SELECT 1 FROM project_members pm
          WHERE pm.project_id = ?
            AND pm.user_id = u.id
            AND pm.status = 'active'
        )`
      );
      filterParams.push(projectId);

      if (hasProyekAnggota) {
        conditions.push(
          `NOT EXISTS (
            SELECT 1 FROM proyek_anggota pa
            WHERE pa.proyek_id = ?
              AND pa.status IN ('active', 'accepted')
              AND (pa.user_id = u.id OR LOWER(pa.email) = LOWER(u.email))
          )`
        );
        filterParams.push(projectId);
      }

      conditions.push(
        `NOT EXISTS (
          SELECT 1 FROM project_invitations pi
          WHERE pi.project_id = ?
            AND pi.status = 'Pending'
            AND (pi.invited_user_id = u.id OR LOWER(pi.invited_email) = LOWER(u.email))
        )`
      );
      filterParams.push(projectId);
    }

    const baseWhere = `WHERE ${conditions.join(' AND ')}`;

    const [[countRow]] = await db.query(
      `SELECT COUNT(*) AS total FROM users u ${baseWhere}`,
      filterParams
    );
    const total = Number(countRow?.total || 0);

    const [rows] = await db.query(
      `SELECT u.id, u.nama, u.email
       FROM users u
       ${baseWhere}
       ORDER BY
         CASE
           WHEN LOWER(u.email) LIKE LOWER(?) ESCAPE '!' OR LOWER(u.nama) LIKE LOWER(?) ESCAPE '!' THEN 0
           ELSE 1
         END,
         u.nama ASC,
         u.id ASC
       LIMIT ? OFFSET ?`,
      [...filterParams, prefixEscaped, prefixEscaped, limit, offset]
    );

    const data = rows.map((u) => ({
      id: u.id,
      nama: u.nama,
      email: u.email,
    }));

    return res.json({
      success: true,
      data,
      pagination: {
        total,
        page,
        limit,
        total_pages: Math.max(Math.ceil(total / limit), 1),
      },
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        success: false,
        message: err.message,
      });
    }
    console.error('[USER SEARCH ERROR]:', {
      message: err.message,
      code: err.code || null,
      userId: req.user?.id || null,
      projectId,
    });
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mencari pengguna. Silakan coba lagi.',
    });
  }
}

module.exports = {
  searchUsers,
};
