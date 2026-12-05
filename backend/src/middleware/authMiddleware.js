const db = require('../config/db');
const { verifyAccessToken } = require('../services/tokenService');
const {
    SYSTEM_ROLES,
    normalizeSystemRole,
    normalizePosisi,
} = require('../config/permissionCatalog');

function normalizeRole(role = '') {
    return String(role).trim().toLowerCase().replace(/\s+/g, ' ');
}

function isSuperAdminRole(role = '') {
    return normalizeSystemRole(role) === 'super_admin';
}

function matchesAllowedRole(userRoleOrPosisi, allowedRole) {
    const normA = normalizePosisi(allowedRole) || normalizeSystemRole(allowedRole);
    const normU = normalizePosisi(userRoleOrPosisi) || normalizeSystemRole(userRoleOrPosisi);
    if (!normA || !normU) return false;
    return normA === normU;
}

async function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const [scheme, token] = authHeader.split(' ');

    if (scheme !== 'Bearer' || !token) {
        return res.status(401).json({
            message: 'Akses ditolak. Access Token tidak ditemukan.',
            code: 'NO_ACCESS_TOKEN',
        });
    }

    try {
        const decoded = verifyAccessToken(token);
        const [rows] = await db.query(
            `SELECT id, nama, email, no_telepon, avatar, posisi, role, is_active, deleted_at,
                    COALESCE(token_version, 1) AS token_version
             FROM users
             WHERE id = ?
             LIMIT 1`,
            [decoded.id]
        );

        const dbUser = rows?.[0];
        if (!dbUser || dbUser.deleted_at) {
            return res.status(401).json({
                message: 'Pengguna tidak ditemukan atau telah dihapus.',
                code: 'USER_NOT_FOUND',
            });
        }

        if (Number(dbUser.is_active) === 0) {
            return res.status(403).json({
                message: 'Akun Anda sedang dinonaktifkan.',
                code: 'ACCOUNT_INACTIVE',
            });
        }

        const systemRole = normalizeSystemRole(dbUser.role);
        if (!SYSTEM_ROLES.includes(systemRole)) {
            return res.status(403).json({
                message: 'Role pengguna tidak dikenali oleh sistem.',
                code: 'INVALID_ROLE',
            });
        }

        // Untuk super_admin, posisi tidak perlu diperiksa
        const posisi = systemRole === 'super_admin' ? null : normalizePosisi(dbUser.posisi);

        // Tolak token lama jika token_version, role, atau posisi di database sudah berubah
        const dbTokenVersion = Number(dbUser.token_version || 1);
        if (
            decoded?.token_version !== undefined &&
            Number(decoded.token_version) !== dbTokenVersion
        ) {
            return res.status(401).json({
                message: 'Sesi Anda telah diperbarui karena perubahan role atau posisi. Silakan login kembali.',
                code: 'SESSION_INVALIDATED',
            });
        }

        if (
            decoded?.role !== undefined &&
            normalizeSystemRole(decoded.role) !== systemRole
        ) {
            return res.status(401).json({
                message: 'Role akun Anda telah berubah. Silakan login kembali.',
                code: 'SESSION_INVALIDATED',
            });
        }

        if (
            systemRole === 'user' &&
            decoded?.posisi !== undefined &&
            normalizePosisi(decoded.posisi) !== posisi
        ) {
            return res.status(401).json({
                message: 'Posisi Anda telah diubah oleh Super Admin. Silakan login kembali.',
                code: 'SESSION_INVALIDATED',
            });
        }

        req.user = {
            id: dbUser.id,
            nama: dbUser.nama,
            email: dbUser.email,
            no_telepon: dbUser.no_telepon || null,
            avatar: dbUser.avatar || null,
            role: systemRole,
            posisi,
            token_version: dbTokenVersion,
            active_project_id: decoded?.active_project_id || null,
            is_active: Number(dbUser.is_active) === 1,
        };
        return next();
    } catch (err) {
        const isExpired = err?.name === 'TokenExpiredError';
        return res.status(401).json({
            message: isExpired
                ? 'Access Token telah kedaluwarsa.'
                : 'Access Token tidak valid.',
            code: isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
        });
    }
}

/**
 * Validasi Role kategori akun ('super_admin' atau 'user')
 */
function requireRole(...allowedRoles) {
    const normalizedAllowed = allowedRoles.map(normalizeSystemRole).filter(Boolean);
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ message: 'Pengguna belum terautentikasi.' });
        }

        const userRole = normalizeSystemRole(req.user.role);
        if (!SYSTEM_ROLES.includes(userRole)) {
            return res.status(403).json({
                message: 'Role pengguna tidak dikenali.',
                code: 'INVALID_ROLE',
            });
        }

        if (!normalizedAllowed.includes(userRole)) {
            return res.status(403).json({
                message: 'Role akun Anda tidak memiliki izin untuk mengakses resource ini.',
            });
        }

        return next();
    };
}

/**
 * Validasi Posisi pengguna (hanya berlaku untuk role = 'user'; super_admin langsung lolos tanpa cek posisi)
 */
function requirePosisi(...allowedPosisi) {
    const normalizedAllowed = allowedPosisi.map((p) => normalizePosisi(p)).filter(Boolean);
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ message: 'Pengguna belum terautentikasi.' });
        }

        if (isSuperAdminRole(req.user.role)) {
            return next();
        }

        if (req.user.role !== 'user') {
            return res.status(403).json({ message: 'Role akun tidak valid.' });
        }

        const effectivePosisi = normalizePosisi(req.projectAccess?.posisi || req.projectAccess?.roleCode || req.user.posisi);
        if (!effectivePosisi) {
            return res.status(403).json({
                message: 'Posisi Anda belum ditetapkan. Silakan tunggu undangan proyek dari Project Manager.',
                code: 'POSITION_NOT_ASSIGNED',
            });
        }

        if (normalizedAllowed.length > 0 && !normalizedAllowed.includes(effectivePosisi)) {
            return res.status(403).json({
                message: 'Posisi Anda tidak memiliki hak akses untuk tindakan ini.',
            });
        }

        return next();
    };
}

function authorizeRoles(...allowedRolesOrPosisi) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ message: 'Pengguna belum terautentikasi.' });
        }

        if (isSuperAdminRole(req.user.role)) {
            return next();
        }

        if (req.user.role !== 'user') {
            return res.status(403).json({ message: 'Role pengguna tidak dikenali.' });
        }

        const effectivePosisi = normalizePosisi(
            req.projectAccess?.posisi || req.projectAccess?.roleCode || req.user.posisi
        );
        if (!effectivePosisi) {
            return res.status(403).json({
                message: 'Posisi Anda belum ditentukan.',
                code: 'POSITION_NOT_ASSIGNED',
            });
        }

        const isAuthorized = allowedRolesOrPosisi.some((target) =>
            matchesAllowedRole(effectivePosisi, target)
        );

        if (!isAuthorized) {
            return res.status(403).json({
                message: 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.',
            });
        }

        return next();
    };
}

function requireSuperAdmin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ message: 'Pengguna belum terautentikasi.' });
    }
    if (!isSuperAdminRole(req.user.role)) {
        return res.status(403).json({
            message: 'Akses khusus Super Admin (role = super_admin).',
        });
    }
    return next();
}

module.exports = {
    authenticateToken,
    requireRole,
    requirePosisi,
    authorizeRoles,
    requireSuperAdmin,
    normalizeRole,
    normalizeSystemRole,
    normalizePosisi,
    isSuperAdminRole,
    matchesAllowedRole,
};
