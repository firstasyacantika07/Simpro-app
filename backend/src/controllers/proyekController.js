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
const { attachProgressImages } = require('./progressController');

const isProjectManager = (posisi = '') => {
    return normalizePosisi(posisi) === 'project_manager';
};

const ALLOWED_PROJECT_STATUSES = new Set([
    'Perencanaan',
    'Berjalan',
    'Selesai',
    'Tertunda',
]);

function parseNullableDate(raw) {
    if (raw === null || raw === undefined) {
        return { value: null, valid: true };
    }
    const str = String(raw).trim();
    if (!str || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined') {
        return { value: null, valid: true };
    }
    const iso = str.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
        return { value: null, valid: false };
    }
    const dt = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== iso) {
        return { value: null, valid: false };
    }
    return { value: iso, valid: true };
}

async function getAllProjects(req, res) {
    const includeArchived =
        req.query?.include_archived === '1' || req.query?.include_archived === 'true';
    const statusFilter = String(req.query?.status || '').trim();
    const lokasiFilter = String(req.query?.lokasi || '').trim();
    const sortBy = String(req.query?.sort || 'newest').trim().toLowerCase();
    const search = String(req.query?.q ?? req.query?.search ?? '').trim();
    const usePagination =
        req.query?.paginated === '1' ||
        req.query?.page !== undefined ||
        req.query?.limit !== undefined;
    const page = Math.max(Number(req.query?.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query?.limit) || 10, 1), 100);

    try {
        const deletedFilter = includeArchived
            ? '1=1'
            : 'p.deleted_at IS NULL AND COALESCE(p.is_archived, 0) = 0';

        let rawRows = [];
        const aggregateJoins = `
            LEFT JOIN (
                SELECT project_id, COUNT(*) AS total_anggota
                FROM project_members
                WHERE status = 'active'
                GROUP BY project_id
            ) agg_pm ON agg_pm.project_id = p.id
            LEFT JOIN (
                SELECT proyek_id, COUNT(*) AS total_bangunan
                FROM proyek_bangunan
                GROUP BY proyek_id
            ) agg_pb ON agg_pb.proyek_id = p.id
            LEFT JOIN (
                SELECT proyek_id, COUNT(*) AS total_mos
                FROM mos
                GROUP BY proyek_id
            ) agg_mos ON agg_mos.proyek_id = p.id
            LEFT JOIN (
                SELECT proyek_id, COUNT(*) AS total_progress
                FROM progress_harian
                GROUP BY proyek_id
            ) agg_ph ON agg_ph.proyek_id = p.id
            LEFT JOIN (
                SELECT pm_mgr.project_id,
                       SUBSTRING_INDEX(
                           GROUP_CONCAT(COALESCE(u_mgr.nama, u_mgr.email) ORDER BY pm_mgr.id ASC SEPARATOR '||'),
                           '||',
                           1
                       ) AS pm_nama
                FROM project_members pm_mgr
                INNER JOIN users u_mgr ON u_mgr.id = pm_mgr.user_id
                WHERE pm_mgr.status = 'active'
                  AND (LOWER(pm_mgr.role_code) LIKE '%manager%' OR LOWER(pm_mgr.role_code) = 'pm')
                GROUP BY pm_mgr.project_id
            ) agg_mgr ON agg_mgr.project_id = p.id
        `;

        if (isSuperAdminRole(req.user?.role)) {
            const [rows] = await db.query(
                `SELECT p.*,
                        COALESCE(agg_mgr.pm_nama, u_creator.nama) AS pm_nama,
                        COALESCE(agg_pm.total_anggota, 0) AS total_anggota,
                        COALESCE(agg_pb.total_bangunan, 0) AS total_bangunan,
                        COALESCE(agg_mos.total_mos, 0) AS total_mos,
                        COALESCE(agg_ph.total_progress, 0) AS total_progress
                 FROM proyek p
                 LEFT JOIN users u_creator ON u_creator.id = p.created_by
                 ${aggregateJoins}
                 WHERE ${deletedFilter}
                 ORDER BY p.created_at DESC, p.id DESC`
            );
            const fullPerms = Object.fromEntries(PERMISSION_CATALOG.map((p) => [p.key, true]));
            rawRows = rows.map((r) => ({
                ...r,
                role_di_proyek: 'SuperAdmin',
                permissions: fullPerms,
            }));
        } else {
            const [rows] = await db.query(
                `SELECT DISTINCT p.*,
                        pm.role_code AS role_di_proyek,
                        pm.status AS status_keanggotaan,
                        COALESCE(agg_mgr.pm_nama, u_creator.nama) AS pm_nama,
                        COALESCE(agg_pm.total_anggota, 0) AS total_anggota,
                        COALESCE(agg_pb.total_bangunan, 0) AS total_bangunan,
                        COALESCE(agg_mos.total_mos, 0) AS total_mos,
                        COALESCE(agg_ph.total_progress, 0) AS total_progress
                 FROM proyek p
                 LEFT JOIN users u_creator ON u_creator.id = p.created_by
                 INNER JOIN project_members pm
                   ON pm.project_id = p.id AND pm.user_id = ? AND pm.status = 'active'
                 ${aggregateJoins}
                 WHERE (${deletedFilter})
                 ORDER BY p.created_at DESC, p.id DESC`,
                [req.user.id]
            );

            const rolePermCache = new Map();
            for (const r of rows) {
                const roleCode = r.role_di_proyek || req.user?.posisi || 'Staff Proyek';
                if (!rolePermCache.has(roleCode)) {
                    rolePermCache.set(roleCode, await getPermissionsForRole(roleCode));
                }
                rawRows.push({
                    ...r,
                    role_di_proyek: roleCode,
                    permissions: rolePermCache.get(roleCode),
                });
            }
        }

        const uniqueLocations = Array.from(
            new Set(
                rawRows
                    .map((p) => String(p.lokasi || '').trim())
                    .filter(Boolean)
            )
        ).sort((a, b) => a.localeCompare(b, 'id'));

        let filtered = rawRows;
        if (statusFilter && statusFilter !== 'ALL') {
            if (statusFilter === 'Arsip') {
                filtered = filtered.filter(
                    (p) => Boolean(p.deleted_at) || Number(p.is_archived || 0) === 1
                );
            } else {
                filtered = filtered.filter(
                    (p) =>
                        String(p.status || '').toLowerCase() === statusFilter.toLowerCase() &&
                        !p.deleted_at &&
                        Number(p.is_archived || 0) === 0
                );
            }
        }

        if (lokasiFilter && lokasiFilter !== 'ALL') {
            const locLower = lokasiFilter.toLowerCase();
            filtered = filtered.filter(
                (p) => String(p.lokasi || '').trim().toLowerCase() === locLower
            );
        }

        if (search) {
            const qLower = search.toLowerCase();
            filtered = filtered.filter((p) => {
                const formattedCode = `prj-${String(p.id).padStart(3, '0')}`;
                return (
                    String(p.nama_proyek || '').toLowerCase().includes(qLower) ||
                    String(p.lokasi || '').toLowerCase().includes(qLower) ||
                    String(p.status || '').toLowerCase().includes(qLower) ||
                    String(p.kode_proyek || '').toLowerCase().includes(qLower) ||
                    formattedCode.includes(qLower) ||
                    `#${p.id}`.includes(qLower)
                );
            });
        }

        filtered = [...filtered].sort((a, b) => {
            if (sortBy === 'name_asc') {
                return String(a.nama_proyek || '').localeCompare(String(b.nama_proyek || ''), 'id');
            }
            if (sortBy === 'name_desc') {
                return String(b.nama_proyek || '').localeCompare(String(a.nama_proyek || ''), 'id');
            }
            if (sortBy === 'progress_desc') {
                return Number(b.persentase_progres || 0) - Number(a.persentase_progres || 0);
            }
            if (sortBy === 'target_asc') {
                const ta = a.target_selesai ? new Date(a.target_selesai).getTime() : Number.MAX_SAFE_INTEGER;
                const tb = b.target_selesai ? new Date(b.target_selesai).getTime() : Number.MAX_SAFE_INTEGER;
                return ta - tb;
            }
            if (sortBy === 'start_desc') {
                const sa = a.tanggal_mulai ? new Date(a.tanggal_mulai).getTime() : 0;
                const sb = b.tanggal_mulai ? new Date(b.tanggal_mulai).getTime() : 0;
                return sb - sa;
            }
            if (sortBy === 'oldest') {
                return Number(a.id) - Number(b.id);
            }
            return Number(b.id) - Number(a.id);
        });

        if (usePagination) {
            const total = filtered.length;
            const totalPages = Math.max(Math.ceil(total / limit), 1);
            const safePage = Math.min(page, totalPages);
            const start = (safePage - 1) * limit;
            return res.json({
                data: filtered.slice(start, start + limit),
                locations: uniqueLocations,
                pagination: {
                    total,
                    page: safePage,
                    limit,
                    total_pages: totalPages,
                },
            });
        }

        return res.json(filtered);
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

async function fetchSyncedBuildingsProgress(projectId) {
    const [rows] = await db.query(
        `WITH building_totals AS (
            SELECT
                ph.bangunan_id,
                ROUND(
                    LEAST(100, GREATEST(0, COALESCE(SUM(ph.bobot_realisasi), 0))),
                    2
                ) AS total_progres,
                MAX(ph.tanggal_laporan) AS last_report_date,
                COUNT(ph.id) AS report_count
            FROM progress_harian ph
            WHERE ph.proyek_id = ?
              AND ph.bangunan_id IS NOT NULL
              AND COALESCE(ph.status, 'submitted') = 'submitted'
            GROUP BY ph.bangunan_id
        )
        SELECT
            pb.id,
            pb.id AS bangunan_id,
            pb.proyek_id,
            pb.nama_bangunan,
            COALESCE(bt.total_progres, 0) AS persentase_progres,
            bt.last_report_date,
            COALESCE(bt.report_count, 0) AS report_count,
            CASE
                WHEN COALESCE(bt.total_progres, 0) >= 100 THEN 'Selesai'
                WHEN COALESCE(bt.total_progres, 0) > 0 THEN 'Berjalan'
                ELSE 'Belum Dimulai'
            END AS status_progres,
            pb.created_at
        FROM proyek_bangunan pb
        LEFT JOIN building_totals bt
          ON bt.bangunan_id = pb.id
        WHERE pb.proyek_id = ?
        ORDER BY pb.id ASC`,
        [projectId, projectId]
    );

    const normalized = rows.map((r) => ({
        ...r,
        persentase_progres: Number(r.persentase_progres || 0),
        report_count: Number(r.report_count || 0),
    }));

    // Sinkronisasi ringan jika ada nilai proyek_bangunan.persentase_progres lama yang belum sesuai akumulasi
    if (normalized.length > 0) {
        const avgProgress = Number(
            Math.min(
                100,
                Math.max(
                    0,
                    normalized.reduce((acc, b) => acc + b.persentase_progres, 0) / normalized.length
                )
            ).toFixed(2)
        );
        await Promise.all([
            ...normalized.map((b) =>
                db.query(
                    `UPDATE proyek_bangunan
                     SET persentase_progres = ?
                     WHERE id = ? AND proyek_id = ? AND persentase_progres <> ?`,
                    [b.persentase_progres, b.id, projectId, b.persentase_progres]
                )
            ),
            db.query(
                `UPDATE proyek
                 SET persentase_progres = ?
                 WHERE id = ? AND persentase_progres <> ?`,
                [avgProgress, projectId, avgProgress]
            ),
        ]).catch(() => {});
    }

    return normalized;
}

async function getBangunanByProject(req, res) {
    const { id } = req.params;
    try {
        res.set('Cache-Control', 'no-store');
        const rows = await fetchSyncedBuildingsProgress(id);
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
        const enrichedRows = await attachProgressImages(rows);
        return res.json(enrichedRows);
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
        const enrichedRows = await attachProgressImages(rows);
        return res.json(enrichedRows);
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

    if (!canCreate && req.user?.id) {
        try {
            const [pmMemberships] = await db.query(
                `SELECT id FROM project_members
                 WHERE user_id = ? AND status = 'active'
                   AND (LOWER(role_code) LIKE '%manager%' OR LOWER(role_code) = 'pm' OR LOWER(role_code) = 'project_manager')
                 LIMIT 1`,
                [req.user.id]
            );
            if (pmMemberships.length > 0) {
                canCreate = true;
            }
        } catch {
            // abaikan
        }
    }

    if (!canCreate) {
        return res.status(403).json({
            message: 'Hanya Project Manager / SuperAdmin yang berwenang menambahkan proyek.',
        });
    }

    const namaProyek = String(req.body?.nama_proyek || '').trim();
    const lokasi = String(req.body?.lokasi || '').trim();
    const parsedStart = parseNullableDate(req.body?.tanggal_mulai);
    const parsedEnd = parseNullableDate(req.body?.target_selesai);
    if (!parsedStart.valid) {
        return res.status(400).json({
            message: 'Format tanggal mulai proyek tidak valid (gunakan YYYY-MM-DD).',
        });
    }
    if (!parsedEnd.valid) {
        return res.status(400).json({
            message: 'Format target selesai proyek tidak valid (gunakan YYYY-MM-DD).',
        });
    }
    const tanggalMulai = parsedStart.value;
    const targetSelesai = parsedEnd.value;
    const rawStatus = String(req.body?.status || 'Perencanaan').trim();
    const status = ALLOWED_PROJECT_STATUSES.has(rawStatus) ? rawStatus : 'Perencanaan';
    const progVal = req.body?.persentase_progres ?? req.body?.progress;
    const gambar = req.body?.gambar;

    if (!namaProyek || !lokasi) {
        return res.status(400).json({ message: 'Nama proyek dan lokasi wajib diisi.' });
    }

    if (tanggalMulai && targetSelesai && tanggalMulai > targetSelesai) {
        return res.status(400).json({
            message: 'Target selesai tidak boleh lebih awal dari tanggal mulai proyek.',
        });
    }

    if (gambar !== undefined && gambar !== null && String(gambar).length > 5 * 1024 * 1024) {
        return res.status(400).json({
            message: 'Ukuran gambar banner proyek terlalu besar (maksimal 5 MB).',
        });
    }

    let conn;
    try {
        conn = await db.getConnection();
        await conn.beginTransaction();

        const columns = ['nama_proyek', 'lokasi', 'status', 'created_by'];
        const placeholders = ['?', '?', '?', '?'];
        const values = [namaProyek, lokasi, status, req.user?.id || null];

        if (tanggalMulai) {
            columns.push('tanggal_mulai');
            placeholders.push('?');
            values.push(tanggalMulai);
        }
        if (targetSelesai) {
            columns.push('target_selesai');
            placeholders.push('?');
            values.push(targetSelesai);
        }
        if (progVal !== undefined && progVal !== '') {
            columns.push('persentase_progres');
            placeholders.push('?');
            values.push(Math.min(Math.max(Number(progVal) || 0, 0), 100));
        }
        if (gambar !== undefined && gambar !== null && String(gambar).trim() !== '') {
            columns.push('gambar');
            placeholders.push('?');
            values.push(gambar);
        }

        const [result] = await conn.query(
            `INSERT INTO proyek (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`,
            values
        );

        const projectId = result.insertId;
        if (req.user?.id && !isSuperAdminRole(req.user?.role)) {
            await conn.query(
                `INSERT INTO project_members (project_id, user_id, role_code, status)
                 VALUES (?, ?, 'Project Manager', 'active')
                 ON DUPLICATE KEY UPDATE role_code = 'Project Manager', status = 'active'`,
                [projectId, req.user.id]
            );
        }

        await conn.commit();

        await logActivity(db, {
            actorUserId: req.user?.id,
            actorRole: req.user?.role || req.user?.posisi,
            action: 'PROJECT_CREATED',
            entityType: 'proyek',
            entityId: projectId,
            projectId,
            details: { nama_proyek: namaProyek, lokasi, status },
            ipAddress: req.ip,
        });

        return res.status(201).json({
            id: projectId,
            data: {
                id: projectId,
                nama_proyek: namaProyek,
                lokasi,
                tanggal_mulai: tanggalMulai,
                target_selesai: targetSelesai,
                status,
            },
            message: 'Proyek berhasil ditambahkan.',
        });
    } catch (error) {
        if (conn) {
            await conn.rollback().catch(() => {});
        }
        console.error('[CREATE PROJECT ERROR]:', error.message);
        return res.status(500).json({
            message: 'Gagal menambah proyek. Pastikan data yang dimasukkan sudah valid.',
        });
    } finally {
        if (conn) {
            conn.release();
        }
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
        const [existingRows] = await db.query(
            'SELECT * FROM proyek WHERE id = ? AND deleted_at IS NULL LIMIT 1',
            [id]
        );
        if (existingRows.length === 0) {
            return res.status(404).json({ message: 'Proyek tidak ditemukan atau telah diarsipkan.' });
        }
        const existing = existingRows[0];

        const updates = [];
        const values = [];

        if (nama_proyek !== undefined) {
            const cleanName = String(nama_proyek).trim();
            if (!cleanName) {
                return res.status(400).json({ message: 'Nama proyek tidak boleh kosong.' });
            }
            updates.push('nama_proyek = ?');
            values.push(cleanName);
        }
        if (lokasi !== undefined) {
            const cleanLokasi = String(lokasi).trim();
            if (!cleanLokasi) {
                return res.status(400).json({ message: 'Lokasi proyek tidak boleh kosong.' });
            }
            updates.push('lokasi = ?');
            values.push(cleanLokasi);
        }

        let nextStart = existing.tanggal_mulai
            ? new Date(existing.tanggal_mulai).toISOString().slice(0, 10)
            : null;
        if (tanggal_mulai !== undefined) {
            const parsedStart = parseNullableDate(tanggal_mulai);
            if (!parsedStart.valid) {
                return res.status(400).json({
                    message: 'Format tanggal mulai proyek tidak valid (gunakan YYYY-MM-DD).',
                });
            }
            nextStart = parsedStart.value;
        }

        let nextEnd = existing.target_selesai
            ? new Date(existing.target_selesai).toISOString().slice(0, 10)
            : null;
        if (target_selesai !== undefined) {
            const parsedEnd = parseNullableDate(target_selesai);
            if (!parsedEnd.valid) {
                return res.status(400).json({
                    message: 'Format target selesai proyek tidak valid (gunakan YYYY-MM-DD).',
                });
            }
            nextEnd = parsedEnd.value;
        }

        if (nextStart && nextEnd && nextStart > nextEnd) {
            return res.status(400).json({
                message: 'Target selesai tidak boleh lebih awal dari tanggal mulai proyek.',
            });
        }

        if (tanggal_mulai !== undefined) {
            updates.push('tanggal_mulai = ?');
            values.push(nextStart);
        }
        if (target_selesai !== undefined) {
            updates.push('target_selesai = ?');
            values.push(nextEnd);
        }

        const progVal = persentase_progres ?? progress;
        if (progVal !== undefined && progVal !== '') {
            updates.push('persentase_progres = ?');
            values.push(Math.min(Math.max(Number(progVal) || 0, 0), 100));
        }
        if (status !== undefined && status !== '') {
            const cleanStatus = String(status).trim();
            if (!ALLOWED_PROJECT_STATUSES.has(cleanStatus)) {
                return res.status(400).json({ message: 'Status proyek tidak valid.' });
            }
            updates.push('status = ?');
            values.push(cleanStatus);
        }
        if (gambar !== undefined) {
            updates.push('gambar = ?');
            values.push(gambar);
        }

        if (updates.length === 0) {
            return res.status(400).json({ message: 'Tidak ada data proyek yang diperbarui.' });
        }

        values.push(id);
        await db.query(`UPDATE proyek SET ${updates.join(', ')} WHERE id = ?`, values);

        await logActivity(db, {
            actorUserId: req.user?.id,
            actorRole: req.user?.role || req.user?.posisi,
            action: 'PROJECT_UPDATED',
            entityType: 'proyek',
            entityId: Number(id),
            projectId: Number(id),
            details: { nama_proyek: nama_proyek || existing.nama_proyek },
            ipAddress: req.ip,
        });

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
            message: 'Hanya Project Manager / PM yang berwenang menghapus atau mengarsipkan proyek.',
        });
    }

    const { id } = req.params;

    try {
        const [existingRows] = await db.query(
            'SELECT id, nama_proyek, deleted_at FROM proyek WHERE id = ? LIMIT 1',
            [id]
        );
        if (existingRows.length === 0 || existingRows[0].deleted_at) {
            return res.status(404).json({ message: 'Proyek tidak ditemukan atau sudah diarsipkan.' });
        }

        const [[mosCountRow]] = await db.query(
            'SELECT COUNT(*) AS cnt FROM mos WHERE proyek_id = ?',
            [id]
        );
        const [[progCountRow]] = await db.query(
            'SELECT COUNT(*) AS cnt FROM progress_harian WHERE proyek_id = ?',
            [id]
        );
        const [[memberCountRow]] = await db.query(
            "SELECT COUNT(*) AS cnt FROM project_members WHERE project_id = ? AND status = 'active'",
            [id]
        );
        const [[bldgCountRow]] = await db.query(
            'SELECT COUNT(*) AS cnt FROM proyek_bangunan WHERE proyek_id = ?',
            [id]
        );

        const hasTransactions =
            Number(mosCountRow?.cnt || 0) > 0 ||
            Number(progCountRow?.cnt || 0) > 0 ||
            Number(bldgCountRow?.cnt || 0) > 0 ||
            Number(memberCountRow?.cnt || 0) > 1;

        // Selalu gunakan soft delete + pengarsipan agar data MOS, progres harian, bangunan, dan riwayat proyek tidak terhapus oleh ON DELETE CASCADE
        await db.query(
            `UPDATE proyek
             SET is_archived = 1,
                 deleted_at = NOW()
             WHERE id = ?`,
            [id]
        );

        await logActivity(db, {
            actorUserId: req.user?.id,
            actorRole: req.user?.role || req.user?.posisi,
            action: 'PROJECT_ARCHIVED',
            entityType: 'proyek',
            entityId: Number(id),
            projectId: Number(id),
            details: {
                nama_proyek: existingRows[0].nama_proyek,
                has_transactions: hasTransactions,
            },
            ipAddress: req.ip,
        });

        return res.json({
            archived: true,
            has_transactions: hasTransactions,
            message: hasTransactions
                ? `Proyek "${existingRows[0].nama_proyek}" dinonaktifkan/diarsipkan. Data MOS, progres harian, dan anggota tetap terjaga.`
                : `Proyek "${existingRows[0].nama_proyek}" berhasil dihapus (diarsipkan).`,
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal menghapus proyek',
            error: error.message,
        });
    }
}

async function restoreProject(req, res) {
    const allowed =
        isSuperAdminRole(req.user?.role) ||
        Boolean(req.projectAccess?.permissions?.['project.manage']) ||
        isProjectManager(req.projectAccess?.roleCode || req.user?.posisi || req.user?.role);
    if (!allowed) {
        return res.status(403).json({
            message: 'Hanya Project Manager / PM yang berwenang memulihkan proyek.',
        });
    }

    const { id } = req.params;
    try {
        const [result] = await db.query(
            `UPDATE proyek
             SET is_archived = 0,
                 deleted_at = NULL
             WHERE id = ?`,
            [id]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Proyek tidak ditemukan.' });
        }
        await logActivity(db, {
            actorUserId: req.user?.id,
            actorRole: req.user?.role || req.user?.posisi,
            action: 'PROJECT_RESTORED',
            entityType: 'proyek',
            entityId: Number(id),
            projectId: Number(id),
            ipAddress: req.ip,
        });
        return res.json({ message: 'Proyek berhasil dipulihkan dan kembali aktif.' });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal memulihkan proyek.',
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
                    COALESCE(
                        (SELECT COALESCE(u_mgr.nama, u_mgr.email)
                         FROM project_members pm_mgr
                         INNER JOIN users u_mgr ON u_mgr.id = pm_mgr.user_id
                         WHERE pm_mgr.project_id = p.id
                           AND pm_mgr.status = 'active'
                           AND (LOWER(pm_mgr.role_code) LIKE '%manager%' OR LOWER(pm_mgr.role_code) = 'pm')
                         ORDER BY pm_mgr.id ASC
                         LIMIT 1),
                        u_creator.nama
                    ) AS pm_nama,
                    (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id = p.id AND pm.status = 'active') AS total_anggota,
                    (SELECT COUNT(*) FROM proyek_bangunan pb WHERE pb.proyek_id = p.id) AS total_bangunan,
                    (SELECT COUNT(*) FROM mos m WHERE m.proyek_id = p.id) AS total_mos,
                    (SELECT COUNT(*) FROM progress_harian ph WHERE ph.proyek_id = p.id) AS total_progress,
                    (SELECT COUNT(*) FROM progress_harian ph2 WHERE ph2.proyek_id = p.id AND ph2.dokumentasi IS NOT NULL AND TRIM(ph2.dokumentasi) <> '') AS total_dokumentasi,
                    GREATEST(
                        COALESCE((SELECT MAX(COALESCE(updated_at, created_at)) FROM progress_harian ph3 WHERE ph3.proyek_id = p.id), '1970-01-01'),
                        COALESCE((SELECT MAX(COALESCE(updated_at, created_at)) FROM mos m2 WHERE m2.proyek_id = p.id), '1970-01-01'),
                        COALESCE(p.created_at, '1970-01-01')
                    ) AS last_activity_at
             FROM proyek p
             LEFT JOIN users u_creator ON u_creator.id = p.created_by
             WHERE p.id = ?
               AND p.deleted_at IS NULL
             LIMIT 1`,
            [id]
        );

        if (!projectRows.length) {
            return res.status(404).json({ message: 'Proyek tidak ditemukan.' });
        }

        const project = projectRows[0];
        if (project.last_activity_at && String(project.last_activity_at).startsWith('1970-01-01')) {
            project.last_activity_at = project.created_at || null;
        }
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

        res.set('Cache-Control', 'no-store');
        const [buildings, members] = await Promise.all([
            fetchSyncedBuildingsProgress(id),
            db
                .query(
                    `SELECT pm.id,
                            pm.user_id,
                            COALESCE(u.nama, u.email) AS nama,
                            u.email,
                            pm.role_code,
                            pm.created_at
                     FROM project_members pm
                     INNER JOIN users u ON u.id = pm.user_id
                     WHERE pm.project_id = ?
                       AND pm.status = 'active'
                     ORDER BY pm.id ASC`,
                    [id]
                )
                .then(([rows]) => rows)
                .catch(() => []),
        ]);
        if (buildings.length > 0) {
            const avgProj = Number(
                Math.min(
                    100,
                    Math.max(
                        0,
                        buildings.reduce((acc, b) => acc + b.persentase_progres, 0) /
                            buildings.length
                    )
                ).toFixed(2)
            );
            project.persentase_progres = avgProj;
        }

        return res.json({
            data: {
                project,
                role: isSuper ? 'super_admin' : 'user',
                posisi,
                role_code: roleCode,
                is_superadmin: isSuper,
                permissions,
                buildings,
                members,
                activity_summary: {
                    total_anggota: Number(project.total_anggota || members.length || 0),
                    total_bangunan: Number(project.total_bangunan || buildings.length || 0),
                    total_mos: Number(project.total_mos || 0),
                    total_progress: Number(project.total_progress || 0),
                    total_dokumentasi: Number(project.total_dokumentasi || 0),
                    last_activity_at: project.last_activity_at || project.created_at || null,
                },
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
    restoreProject,
    getProjectWorkspaceContext,
    removeProjectMember,
};