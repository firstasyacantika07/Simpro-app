const db = require('../config/db');
const { isSuperAdminRole, matchesAllowedRole } = require('./authMiddleware');
const {
    getPermissionsForRole,
    normalizePosisi,
    getPosisiDisplayLabel,
    PERMISSION_CATALOG,
} = require('../config/permissionCatalog');

function resolveProjectId(req) {
    return (
        req.params?.projectId ||
        req.params?.id ||
        req.body?.proyek_id ||
        req.body?.project_id ||
        req.query?.proyek_id ||
        req.query?.project_id ||
        null
    );
}

async function resolveProjectIdFromEntity(entityTable, recordId) {
    if (!entityTable || !recordId) return null;
    const allowedTables = new Set(['mos', 'progress_harian', 'progress_images']);
    if (!allowedTables.has(entityTable)) return null;

    const [rows] = await db.query(
        `SELECT proyek_id FROM ${entityTable} WHERE id = ? LIMIT 1`,
        [Number(recordId)]
    );
    return rows?.[0]?.proyek_id || null;
}

function requireProjectAccess(optionsOrRoles = []) {
    const opts = Array.isArray(optionsOrRoles)
        ? { allowedRoles: optionsOrRoles }
        : optionsOrRoles || {};

    const allowedProjectRoles = Array.isArray(opts.allowedRoles) ? opts.allowedRoles : [];
    const permissionKey = opts.permissionKey || null;
    const entityTable = opts.entityTable || null;
    const entityParam = opts.entityParam || 'id';
    const optionalProject = Boolean(opts.optionalProject);

    return async (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ message: 'Pengguna belum terautentikasi.' });
        }

        // super_admin tidak perlu dicek posisi atau keanggotaan proyek
        if (isSuperAdminRole(req.user.role)) {
            const fullPerms = Object.fromEntries(PERMISSION_CATALOG.map((p) => [p.key, true]));
            req.projectAccess = {
                isSuperAdmin: true,
                role: 'super_admin',
                posisi: null,
                roleCode: 'Super Admin',
                permissions: fullPerms,
            };
            return next();
        }

        if (req.user.role !== 'user') {
            return res.status(403).json({
                message: 'Role pengguna tidak dikenali oleh sistem.',
            });
        }

        try {
            let projectId = null;

            if (entityTable && req.params?.[entityParam]) {
                projectId = await resolveProjectIdFromEntity(entityTable, req.params[entityParam]);
                if (!projectId) {
                    return res.status(404).json({ message: 'Data tidak ditemukan pada proyek mana pun.' });
                }
            } else {
                projectId = resolveProjectId(req);
            }

            if (!projectId) {
                if (optionalProject) {
                    const userPosisi = normalizePosisi(req.user.posisi);
                    if (!userPosisi) {
                        return res.status(403).json({
                            message: 'Posisi Anda belum ditetapkan. Tunggu undangan dari Project Manager.',
                            code: 'POSITION_NOT_ASSIGNED',
                        });
                    }
                    const perms = await getPermissionsForRole(userPosisi);
                    if (permissionKey && !perms[permissionKey]) {
                        return res.status(403).json({
                            message: 'Posisi Anda tidak memiliki hak akses untuk tindakan ini.',
                        });
                    }
                    req.projectAccess = {
                        projectId: null,
                        role: 'user',
                        posisi: userPosisi,
                        roleCode: getPosisiDisplayLabel(userPosisi),
                        isSuperAdmin: false,
                        permissions: perms,
                    };
                    return next();
                }
                return res.status(400).json({ message: 'ID proyek wajib disertakan.' });
            }

            const [projRows] = await db.query(
                'SELECT id, deleted_at FROM proyek WHERE id = ? LIMIT 1',
                [Number(projectId)]
            );
            if (!projRows.length) {
                return res.status(404).json({ message: 'Proyek tidak ditemukan.' });
            }
            if (projRows[0].deleted_at && !req.path.endsWith('/restore')) {
                return res.status(404).json({
                    message: 'Proyek telah diarsipkan atau dinonaktifkan.',
                    code: 'PROJECT_ARCHIVED',
                });
            }

            const [memberRows] = await db.query(
                `SELECT role_code, status
                 FROM project_members
                 WHERE project_id = ? AND user_id = ? AND status = 'active'
                 LIMIT 1`,
                [Number(projectId), req.user.id]
            );

            let membership = memberRows?.[0] || null;

            if (!membership) {
                const [legacyRows] = await db.query(
                    `SELECT role_proyek AS role_code, status
                     FROM proyek_anggota
                     WHERE proyek_id = ?
                       AND (user_id = ? OR LOWER(email) = LOWER(?))
                       AND status IN ('active', 'accepted')
                     LIMIT 1`,
                    [Number(projectId), req.user.id, req.user.email || '']
                );
                membership = legacyRows?.[0] || null;
            }

            if (!membership) {
                return res.status(403).json({
                    message: 'Anda tidak terdaftar sebagai anggota aktif pada proyek ini.',
                });
            }

            const dbUserPosisi = normalizePosisi(req.user.posisi);
            if (!dbUserPosisi) {
                return res.status(403).json({
                    message: 'Posisi Anda belum ditetapkan atau telah dicabut. Silakan hubungi Super Admin / Project Manager.',
                    code: 'POSITION_NOT_ASSIGNED',
                });
            }

            const posisi = normalizePosisi(membership.role_code) || dbUserPosisi;
            if (!posisi) {
                return res.status(403).json({
                    message: 'Posisi proyek Anda belum ditetapkan.',
                    code: 'POSITION_NOT_ASSIGNED',
                });
            }

            const permissions = await getPermissionsForRole(posisi);

            let hasAccess = true;

            if (permissionKey) {
                const permAllowed = Boolean(permissions[permissionKey]);
                const fallbackRoleMatch =
                    allowedProjectRoles.length > 0 &&
                    allowedProjectRoles.some((r) => matchesAllowedRole(posisi, r));
                hasAccess = permAllowed || (permissions[permissionKey] === undefined && fallbackRoleMatch);
            } else if (allowedProjectRoles.length > 0) {
                hasAccess = allowedProjectRoles.some((r) => matchesAllowedRole(posisi, r));
            }

            if (!hasAccess) {
                return res.status(403).json({
                    message: 'Posisi Anda pada proyek ini tidak memiliki hak akses untuk melakukan aksi ini.',
                });
            }

            req.projectAccess = {
                projectId: Number(projectId),
                role: 'user',
                posisi,
                roleCode: membership.role_code || getPosisiDisplayLabel(posisi),
                isSuperAdmin: false,
                permissions,
            };
            return next();
        } catch (err) {
            console.error('Project access check error:', err);
            return res.status(500).json({
                message: 'Gagal memverifikasi hak akses proyek.',
            });
        }
    };
}

module.exports = {
    requireProjectAccess,
    resolveProjectId,
};
