const db = require('../config/db');
const { isSuperAdminRole } = require('../middleware/authMiddleware');
const {
    getPermissionsForRole,
    getActiveProjectRolesFromDb,
    normalizePosisi,
    getPosisiDisplayLabel,
    PERMISSION_CATALOG,
} = require('../config/permissionCatalog');
const {
    checkInviteEmailStatus,
    createInvitationRequest,
    listInvitationsForPm,
    cancelInvitationByPm,
    resendInvitationByPm,
    logActivity,
} = require('../services/invitationService');

const isProjectManager = (posisi = '') => {
    return normalizePosisi(posisi) === 'project_manager';
};

async function getAllProjects(req, res) {
    try {
        if (isSuperAdminRole(req.user?.role)) {
            const [rows] = await db.query('SELECT * FROM proyek ORDER BY created_at DESC, id DESC');
            const fullPerms = Object.fromEntries(PERMISSION_CATALOG.map((p) => [p.key, true]));
            return res.json(
                rows.map((r) => ({
                    ...r,
                    role_di_proyek: 'SuperAdmin',
                    permissions: fullPerms,
                }))
            );
        }

        const [rows] = await db.query(
            `SELECT DISTINCT p.*,
              COALESCE(pm.role_code, pa.role_proyek) AS role_di_proyek,
              COALESCE(pm.status, pa.status) AS status_keanggotaan
       FROM proyek p
       LEFT JOIN project_members pm
         ON pm.project_id = p.id AND pm.user_id = ? AND pm.status = 'active'
       LEFT JOIN proyek_anggota pa
         ON pa.proyek_id = p.id
        AND (pa.user_id = ? OR LOWER(pa.email) = LOWER(?))
        AND pa.status IN ('active', 'accepted')
       WHERE pm.id IS NOT NULL OR pa.id IS NOT NULL
       ORDER BY p.created_at DESC, p.id DESC`,
            [req.user.id, req.user.id, req.user.email || '']
        );

        const rolePermCache = new Map();
        const enriched = [];
        for (const r of rows) {
            const roleCode = r.role_di_proyek || req.user?.posisi || 'Staff Proyek';
            if (!rolePermCache.has(roleCode)) {
                rolePermCache.set(roleCode, await getPermissionsForRole(roleCode));
            }
            enriched.push({
                ...r,
                role_di_proyek: roleCode,
                permissions: rolePermCache.get(roleCode),
            });
        }
        return res.json(enriched);
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal mengambil data proyek',
            error: error.message,
        });
    }
}

async function getActiveRolesForWorkspace(req, res) {
    try {
        const roles = await getActiveProjectRolesFromDb({ includeSuperAdmin: false });
        return res.json({ data: roles });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal memuat daftar role aktif.',
            error: error.message,
        });
    }
}

async function getBangunanByProject(req, res) {
    const { id } = req.params;
    try {
        const [rows] = await db.query(
            `SELECT pb.id,
              pb.proyek_id,
              pb.nama_bangunan,
              COALESCE(
                  (
                      SELECT ph.bobot_realisasi
                      FROM progress_harian ph
                      WHERE ph.proyek_id = pb.proyek_id
                        AND (ph.bangunan_id = pb.id OR LOWER(ph.nama_bangunan) = LOWER(pb.nama_bangunan))
                      ORDER BY ph.tanggal_laporan DESC, ph.id DESC
                      LIMIT 1
                  ),
                  pb.persentase_progres,
                  0
              ) AS persentase_progres,
              pb.created_at
       FROM proyek_bangunan pb
       WHERE pb.proyek_id = ?
       ORDER BY pb.id ASC`,
            [id]
        );
        return res.json(rows);
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal memuat daftar bangunan',
            error: error.message,
        });
    }
}

async function createBangunan(req, res) {
    const allowed =
        isSuperAdminRole(req.user?.role) ||
        Boolean(req.projectAccess?.permissions?.['building.manage']) ||
        isProjectManager(req.projectAccess?.roleCode || req.user?.posisi || req.user?.role);
    if (!allowed) {
        return res.status(403).json({
            message: 'Anda tidak memiliki hak akses untuk menambahkan bangunan pada proyek ini.',
        });
    }

    const { id } = req.params;
    const namaBangunan =
        typeof req.body?.nama_bangunan === 'string' ? req.body.nama_bangunan.trim() : '';
    const bobotAwal =
        req.body?.persentase_progres !== undefined && req.body?.persentase_progres !== ''
            ? Math.min(Math.max(Number(req.body.persentase_progres) || 0, 0), 100)
            : 0;

    if (!namaBangunan) {
        return res.status(400).json({ message: 'Nama bangunan wajib diisi.' });
    }

    try {
        const [proyekRows] = await db.query(
            'SELECT id, nama_proyek FROM proyek WHERE id = ?',
            [id]
        );
        if (proyekRows.length === 0) {
            return res.status(404).json({ message: 'Proyek tidak ditemukan.' });
        }

        const [result] = await db.query(
            `INSERT INTO proyek_bangunan (proyek_id, nama_bangunan, persentase_progres)
       VALUES (?, ?, ?)`,
            [id, namaBangunan, bobotAwal]
        );

        return res.status(201).json({
            id: result.insertId,
            proyek_id: Number(id),
            nama_bangunan: namaBangunan,
            persentase_progres: bobotAwal,
            message: `Bangunan "${namaBangunan}" berhasil ditambahkan ke proyek ${proyekRows[0].nama_proyek}.`,
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Nama bangunan sudah ada di proyek ini.' });
        }
        return res.status(500).json({
            message: 'Gagal menambah bangunan',
            error: error.message,
        });
    }
}

async function deleteBangunan(req, res) {
    const allowed =
        isSuperAdminRole(req.user?.role) ||
        Boolean(req.projectAccess?.permissions?.['building.manage']) ||
        isProjectManager(req.projectAccess?.roleCode || req.user?.posisi || req.user?.role);
    if (!allowed) {
        return res.status(403).json({
            message: 'Anda tidak memiliki hak akses untuk menghapus bangunan pada proyek ini.',
        });
    }

    const { id, bangunanId } = req.params;
    try {
        const [result] = await db.query(
            'DELETE FROM proyek_bangunan WHERE id = ? AND proyek_id = ?',
            [bangunanId, id]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Data bangunan tidak ditemukan.' });
        }
        return res.json({ message: 'Bangunan berhasil dihapus.' });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal menghapus bangunan',
            error: error.message,
        });
    }
}

async function getProgressHarianByProject(req, res) {
    const { id } = req.params;
    const { bangunan_id } = req.query;

    try {
        const params = [id];
        let whereClause = 'WHERE ph.proyek_id = ?';

        if (bangunan_id) {
            whereClause += ' AND ph.bangunan_id = ?';
            params.push(bangunan_id);
        }

        const [rows] = await db.query(
            `SELECT ph.id,
              ph.proyek_id,
              ph.bangunan_id,
              COALESCE(ph.nama_bangunan, pb.nama_bangunan) AS nama_bangunan,
              ph.uraian_pekerjaan,
              ph.tanggal_laporan,
              ph.bobot_realisasi,
              ph.catatan,
              ph.catatan AS kendala,
              ph.cuaca,
              ph.dokumentasi,
              ph.created_by,
              u.nama AS dibuat_oleh,
              ph.created_at,
              ph.updated_at
       FROM progress_harian ph
       LEFT JOIN proyek_bangunan pb ON pb.id = ph.bangunan_id
       LEFT JOIN users u ON u.id = ph.created_by
       ${whereClause}
       ORDER BY ph.tanggal_laporan DESC, ph.id DESC`,
            params
        );
        return res.json(rows);
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal memuat progress harian',
            error: error.message,
        });
    }
}

async function getProjectMembers(req, res) {
    const { id } = req.params;
    try {
        const [rows] = await db.query(
            `SELECT pm.id, pm.project_id AS proyek_id, pm.user_id, u.email,
              pm.role_code AS role_proyek, pm.status, pm.created_at,
              COALESCE(u.nama, u.email) AS nama,
              COALESCE(pm.role_code, u.posisi) AS posisi
       FROM project_members pm
       INNER JOIN users u ON u.id = pm.user_id
       WHERE pm.project_id = ? AND pm.status = 'active'
       ORDER BY pm.created_at DESC`,
            [id]
        );
        return res.json(rows);
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal memuat anggota proyek',
            error: error.message,
        });
    }
}

async function getMyInvitationRequests(req, res) {
    try {
        const projectId = req.query?.proyek_id || req.query?.project_id || null;
        const rows = await listInvitationsForPm(req.user, projectId);
        return res.json({ data: rows });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ message: error.message });
        }
        return res.status(500).json({
            message: 'Gagal memuat daftar undangan proyek',
            error: error.message,
        });
    }
}

async function getProjectInvitations(req, res) {
    try {
        const rows = await listInvitationsForPm(req.user, Number(req.params.id));
        return res.json({ data: rows });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ message: error.message });
        }
        return res.status(500).json({
            message: 'Gagal memuat daftar undangan proyek',
            error: error.message,
        });
    }
}

async function checkInviteEmail(req, res) {
    try {
        const result = await checkInviteEmailStatus(Number(req.params.id), req.query?.email || '');
        return res.json({ data: result });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ message: error.message });
        }
        return res.status(500).json({
            message: 'Gagal memeriksa email undangan',
            error: error.message,
        });
    }
}

async function cancelProjectInvitation(req, res) {
    try {
        const result = await cancelInvitationByPm({
            user: req.user,
            projectId: Number(req.params.id),
            invitationId: Number(req.params.invitationId),
            ipAddress: req.ip,
        });
        return res.json(result);
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ message: error.message });
        }
        return res.status(500).json({
            message: 'Gagal membatalkan undangan proyek',
            error: error.message,
        });
    }
}

async function resendProjectInvitation(req, res) {
    try {
        const result = await resendInvitationByPm({
            user: req.user,
            projectId: Number(req.params.id),
            invitationId: Number(req.params.invitationId),
            ipAddress: req.ip,
        });
        return res.json(result);
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ message: error.message });
        }
        return res.status(500).json({
            message: 'Gagal mengirim ulang undangan proyek',
            error: error.message,
        });
    }
}

async function requestProjectInvitation(req, res) {
    const effectiveRole = req.user?.role_di_proyek || req.user?.posisi || '';
    if (!isSuperAdminRole(req.user?.role) && !isProjectManager(effectiveRole)) {
        return res.status(403).json({
            message: 'Hanya Project Manager yang berwenang mengajukan permintaan undangan proyek.',
        });
    }

    const { id } = req.params;
    const invitedEmail = req.body?.invited_email ?? req.body?.email ?? '';
    const requestedRole =
        req.body?.requested_role_code ?? req.body?.requested_role ?? req.body?.role_proyek ?? '';

    try {
        const result = await createInvitationRequest({
            user: req.user,
            projectId: Number(id),
            invitedEmail,
            requestedRole,
            ipAddress: req.ip,
        });
        return res.status(201).json(result);
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ message: error.message });
        }
        return res.status(500).json({
            message: 'Gagal mengajukan permintaan undangan',
            error: error.message,
        });
    }
}

async function createProject(req, res) {
    let canCreate =
        isSuperAdminRole(req.user?.role) ||
        isProjectManager(req.user?.posisi || req.user?.role);

    if (!canCreate && req.user?.posisi) {
        const perms = await getPermissionsForRole(req.user.posisi);
        canCreate = Boolean(perms['project.manage']);
    }

    if (!canCreate) {
        return res.status(403).json({
            message: 'Hanya Project Manager / SuperAdmin yang berwenang menambahkan proyek.',
        });
    }

    const {
        nama_proyek,
        lokasi,
        tanggal_mulai,
        target_selesai,
        persentase_progres,
        progress,
        status,
        gambar,
    } = req.body;

    if (!nama_proyek || !lokasi) {
        return res.status(400).json({ message: 'Nama proyek dan lokasi wajib diisi.' });
    }

    try {
        const columns = ['nama_proyek', 'lokasi'];
        const placeholders = ['?', '?'];
        const values = [nama_proyek, lokasi];

        if (tanggal_mulai !== undefined && tanggal_mulai !== '') {
            columns.push('tanggal_mulai');
            placeholders.push('?');
            values.push(tanggal_mulai);
        }
        if (target_selesai !== undefined && target_selesai !== '') {
            columns.push('target_selesai');
            placeholders.push('?');
            values.push(target_selesai);
        }

        const progVal = persentase_progres ?? progress;
        if (progVal !== undefined && progVal !== '') {
            columns.push('persentase_progres');
            placeholders.push('?');
            values.push(Number(progVal) || 0);
        }
        if (status !== undefined && status !== '') {
            columns.push('status');
            placeholders.push('?');
            values.push(status);
        }
        if (gambar !== undefined) {
            columns.push('gambar');
            placeholders.push('?');
            values.push(gambar);
        }

        const [result] = await db.query(
            `INSERT INTO proyek (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`,
            values
        );

        const projectId = result.insertId;
        if (req.user?.id && !isSuperAdminRole(req.user?.role)) {
            await db.query(
                `INSERT INTO project_members (project_id, user_id, role_code, status)
         VALUES (?, ?, 'Project Manager', 'active')
         ON DUPLICATE KEY UPDATE role_code = 'Project Manager', status = 'active'`,
                [projectId, req.user.id]
            );
        }

        await logActivity(db, {
            actorUserId: req.user?.id,
            actorRole: req.user?.role || req.user?.posisi,
            action: 'PROJECT_CREATED',
            entityType: 'proyek',
            entityId: projectId,
            projectId,
            details: { nama_proyek, lokasi },
            ipAddress: req.ip,
        });

        return res.status(201).json({
            id: projectId,
            message: 'Proyek berhasil ditambahkan',
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal menambah proyek',
            error: error.message,
        });
    }
}

async function updateProject(req, res) {
    const allowed =
        isSuperAdminRole(req.user?.role) ||
        Boolean(req.projectAccess?.permissions?.['project.manage']) ||
        isProjectManager(req.projectAccess?.roleCode || req.user?.posisi || req.user?.role);
    if (!allowed) {
        return res.status(403).json({
            message: 'Hanya Project Manager / PM yang berwenang memperbarui proyek.',
        });
    }

    const { id } = req.params;
    const {
        nama_proyek,
        lokasi,
        tanggal_mulai,
        target_selesai,
        persentase_progres,
        progress,
        status,
        gambar,
    } = req.body;

    try {
        const updates = [];
        const values = [];

        if (nama_proyek !== undefined) {
            updates.push('nama_proyek = ?');
            values.push(nama_proyek);
        }
        if (lokasi !== undefined) {
            updates.push('lokasi = ?');
            values.push(lokasi);
        }
        if (tanggal_mulai !== undefined) {
            updates.push('tanggal_mulai = ?');
            values.push(tanggal_mulai || null);
        }
        if (target_selesai !== undefined) {
            updates.push('target_selesai = ?');
            values.push(target_selesai || null);
        }

        const progVal = persentase_progres ?? progress;
        if (progVal !== undefined) {
            updates.push('persentase_progres = ?');
            values.push(Number(progVal) || 0);
        }
        if (status !== undefined && status !== '') {
            updates.push('status = ?');
            values.push(status);
        }
        if (gambar !== undefined) {
            updates.push('gambar = ?');
            values.push(gambar);
        }

        if (updates.length === 0) {
            return res.status(400).json({ message: 'Tidak ada data proyek yang diperbarui.' });
        }

        values.push(id);
        const [result] = await db.query(
            `UPDATE proyek SET ${updates.join(', ')} WHERE id = ?`,
            values
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Proyek tidak ditemukan.' });
        }

        return res.json({ message: 'Proyek berhasil diperbarui.' });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal memperbarui proyek',
            error: error.message,
        });
    }
}

async function deleteProject(req, res) {
    const allowed =
        isSuperAdminRole(req.user?.role) ||
        Boolean(req.projectAccess?.permissions?.['project.manage']) ||
        isProjectManager(req.projectAccess?.roleCode || req.user?.posisi || req.user?.role);
    if (!allowed) {
        return res.status(403).json({
            message: 'Hanya Project Manager / PM yang berwenang menghapus proyek.',
        });
    }

    const { id } = req.params;

    try {
        const [result] = await db.query('DELETE FROM proyek WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Proyek tidak ditemukan.' });
        }
        return res.json({ message: 'Proyek berhasil dihapus.' });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal menghapus proyek',
            error: error.message,
        });
    }
}

// Tambahkan fungsi ini di backend/src/controllers/proyekController.js
async function getProjectWorkspaceContext(req, res) {
    const { id } = req.params;
    try {
        const [projectRows] = await db.query(
            `SELECT p.*,
                    (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id = p.id AND pm.status = 'active') AS total_anggota,
                    (SELECT COUNT(*) FROM proyek_bangunan pb WHERE pb.proyek_id = p.id) AS total_bangunan
             FROM proyek p
             WHERE p.id = ?
             LIMIT 1`,
            [id]
        );

        if (!projectRows.length) {
            return res.status(404).json({ message: 'Proyek tidak ditemukan.' });
        }

        const project = projectRows[0];
        const isSuper = isSuperAdminRole(req.user?.role);

        const posisi = isSuper
            ? null
            : normalizePosisi(req.projectAccess?.posisi || req.projectAccess?.roleCode || req.user?.posisi) ||
              'staff_proyek';

        let roleCode = isSuper
            ? 'Super Admin'
            : req.projectAccess?.roleCode || getPosisiDisplayLabel(posisi);

        if (!isSuper && !req.projectAccess?.roleCode) {
            const [memberRows] = await db.query(
                `SELECT role_code
                 FROM project_members
                 WHERE project_id = ? AND user_id = ? AND status = 'active'
                 LIMIT 1`,
                [id, req.user.id]
            );
            if (memberRows.length > 0 && memberRows[0].role_code) {
                roleCode = memberRows[0].role_code;
            }
        }

        let permissions = req.projectAccess?.permissions || null;
        if (!permissions) {
            permissions = await getPermissionsForRole(isSuper ? 'super_admin' : posisi || roleCode);
        }

        const [buildings] = await db.query(
            `SELECT id, proyek_id, nama_bangunan, persentase_progres, created_at
             FROM proyek_bangunan
             WHERE proyek_id = ?
             ORDER BY id ASC`,
            [id]
        );

        return res.json({
            data: {
                project,
                role: isSuper ? 'super_admin' : 'user',
                posisi,
                role_code: roleCode,
                is_superadmin: isSuper,
                permissions,
                buildings,
            },
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal memuat konteks workspace proyek.',
            error: error.message,
        });
    }
}

// Tambahkan di backend/src/controllers/proyekController.js
async function removeProjectMember(req, res) {
    const { id, memberId } = req.params;
    const effectiveRole = req.projectAccess?.roleCode || req.user?.posisi || req.user?.role || '';
    if (!isSuperAdminRole(req.user?.role) && !isProjectManager(effectiveRole)) {
        return res.status(403).json({
            message: 'Hanya Project Manager yang berwenang mengeluarkan anggota proyek.',
        });
    }

    try {
        const [result] = await db.query(
            `UPDATE project_members
             SET status = 'inactive'
             WHERE id = ? AND project_id = ?`,
            [Number(memberId), Number(id)]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Anggota proyek tidak ditemukan.' });
        }
        return res.json({ message: 'Keanggotaan berhasil dinonaktifkan.' });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal memperbarui status anggota proyek.',
            error: error.message,
        });
    }
}

module.exports = {
    getAllProjects,
    getActiveRolesForWorkspace,
    getBangunanByProject,
    createBangunan,
    deleteBangunan,
    getProgressHarianByProject,
    getProjectMembers,
    getMyInvitationRequests,
    getProjectInvitations,
    checkInviteEmail,
    requestProjectInvitation,
    cancelProjectInvitation,
    resendProjectInvitation,
    createProject,
    updateProject,
    deleteProject,
    getProjectWorkspaceContext,
    removeProjectMember,
};