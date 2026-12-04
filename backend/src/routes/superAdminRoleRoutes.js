const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authenticateToken, requireSuperAdmin } = require('../middleware/authMiddleware');
const {
    PERMISSION_CATALOG,
    isSystemProtectedRole,
    buildFallbackPermissionsForRole,
    normalizePosisi,
} = require('../config/permissionCatalog');
const { logActivity } = require('../services/invitationService');

router.use(authenticateToken, requireSuperAdmin);

router.get('/roles', async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT pr.id,
                    pr.role_name,
                    COALESCE(NULLIF(pr.posisi_code, ''), LOWER(REPLACE(TRIM(pr.role_name), ' ', '_'))) AS posisi_code,
                    pr.description,
                    pr.is_active,
                    COALESCE(pr.is_system, 0) AS is_system,
                    pr.created_at,
                    (SELECT COUNT(*) FROM project_members pm WHERE LOWER(pm.role_code) = LOWER(pr.role_name) AND pm.status = 'active') AS active_members_count,
                    (SELECT COUNT(*) FROM users u WHERE LOWER(COALESCE(u.posisi, '')) IN (LOWER(pr.role_name), LOWER(COALESCE(pr.posisi_code, '')))) AS users_count
             FROM project_roles pr
             ORDER BY COALESCE(pr.is_system, 0) DESC, pr.id ASC`
        );

        const [permRows] = await db.query(
            'SELECT role_name, permission_key, is_allowed FROM role_permissions'
        ).catch(() => [[]]);

        const permMap = new Map();
        for (const p of permRows) {
            const key = String(p.role_name || '').toLowerCase();
            if (!permMap.has(key)) permMap.set(key, {});
            permMap.get(key)[p.permission_key] = Number(p.is_allowed) === 1;
        }

        const enriched = rows.map((r) => ({
            ...r,
            is_active: Number(r.is_active) !== 0,
            is_system: Number(r.is_system) === 1 || isSystemProtectedRole(r.role_name),
            permissions: permMap.get(String(r.role_name || '').toLowerCase()) || buildFallbackPermissionsForRole(r.role_name),
        }));

        return res.json({ data: enriched });
    } catch (err) {
        return res.status(500).json({ message: 'Gagal memuat daftar role.', error: err.message });
    }
});

router.post('/roles', async (req, res) => {
    const roleName = String(req.body?.role_name || '').trim();
    const description = String(req.body?.description || '').trim() || null;
    const initialPermissions =
        req.body?.permissions && typeof req.body.permissions === 'object'
            ? req.body.permissions
            : null;

    if (!roleName) {
        return res.status(400).json({ message: 'Nama role wajib diisi.' });
    }

    if (roleName.length > 100) {
        return res.status(400).json({ message: 'Nama role maksimal 100 karakter.' });
    }

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const posisiCode = normalizePosisi(roleName);
        const [result] = await conn.query(
            'INSERT INTO project_roles (role_name, posisi_code, description, is_active, is_system) VALUES (?, ?, ?, 1, 0)',
            [roleName, posisiCode, description]
        );

        const validKeys = new Set(PERMISSION_CATALOG.map((p) => p.key));
        const defaultPerms = buildFallbackPermissionsForRole(roleName);

        for (const perm of PERMISSION_CATALOG) {
            const allowed =
                initialPermissions && Object.prototype.hasOwnProperty.call(initialPermissions, perm.key)
                    ? Boolean(initialPermissions[perm.key])
                    : Boolean(defaultPerms[perm.key]);
            if (validKeys.has(perm.key)) {
                await conn.query(
                    `INSERT INTO role_permissions (role_name, permission_key, is_allowed)
                     VALUES (?, ?, ?)
                     ON DUPLICATE KEY UPDATE is_allowed = VALUES(is_allowed)`,
                    [roleName, perm.key, allowed ? 1 : 0]
                );
            }
        }

        await conn.commit();

        await logActivity(db, {
            actorUserId: req.user.id,
            actorRole: req.user.role,
            action: 'PROJECT_ROLE_CREATED',
            entityType: 'project_roles',
            entityId: result.insertId,
            details: { role_name: roleName, description },
            ipAddress: req.ip,
        });

        return res.status(201).json({
            id: result.insertId,
            role_name: roleName,
            description,
            is_active: true,
            is_system: false,
            message: 'Role baru berhasil ditambahkan.',
        });
    } catch (err) {
        await conn.rollback();
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Nama role sudah terdaftar.' });
        }
        return res.status(500).json({ message: 'Gagal menambah role.', error: err.message });
    } finally {
        conn.release();
    }
});

router.put('/roles/:id', async (req, res) => {
    const { id } = req.params;
    const roleName = String(req.body?.role_name || '').trim();
    const description =
        req.body?.description !== undefined ? String(req.body.description || '').trim() || null : undefined;
    const isActive = req.body?.is_active !== undefined ? Boolean(req.body.is_active) : undefined;
    const nextPermissions =
        req.body?.permissions && typeof req.body.permissions === 'object'
            ? req.body.permissions
            : null;

    if (!roleName) {
        return res.status(400).json({ message: 'Nama role wajib diisi.' });
    }

    const conn = await db.getConnection();
    try {
        const [existingRows] = await conn.query(
            'SELECT id, role_name, description, is_active, COALESCE(is_system, 0) AS is_system FROM project_roles WHERE id = ? LIMIT 1',
            [Number(id)]
        );
        if (!existingRows.length) {
            return res.status(404).json({ message: 'Data role tidak ditemukan.' });
        }

        const existing = existingRows[0];
        const protectedRole = Number(existing.is_system) === 1 || isSystemProtectedRole(existing.role_name);

        if (protectedRole) {
            if (existing.role_name.toLowerCase() !== roleName.toLowerCase()) {
                return res.status(400).json({
                    message: `Role sistem "${existing.role_name}" dilindungi dan namanya tidak dapat diubah.`,
                });
            }
            if (isActive === false) {
                return res.status(400).json({
                    message: `Role sistem "${existing.role_name}" tidak dapat dinonaktifkan.`,
                });
            }
        }

        await conn.beginTransaction();

        const posisiCode = normalizePosisi(roleName);
        const updates = ['role_name = ?', 'posisi_code = ?'];
        const values = [roleName, posisiCode];

        if (description !== undefined) {
            updates.push('description = ?');
            values.push(description);
        }
        if (isActive !== undefined) {
            updates.push('is_active = ?');
            values.push(isActive ? 1 : 0);
        }

        values.push(Number(id));
        await conn.query(`UPDATE project_roles SET ${updates.join(', ')} WHERE id = ?`, values);

        // Sinkronkan perubahan nama role ke tabel relasi bila nama berubah
        if (existing.role_name !== roleName) {
            await conn.query(
                'UPDATE role_permissions SET role_name = ? WHERE LOWER(role_name) = LOWER(?)',
                [roleName, existing.role_name]
            );
            await conn.query(
                'UPDATE project_members SET role_code = ? WHERE LOWER(role_code) = LOWER(?)',
                [roleName, existing.role_name]
            );
            await conn.query(
                'UPDATE users SET posisi = ? WHERE LOWER(COALESCE(posisi, \'\')) = LOWER(?)',
                [roleName, existing.role_name]
            );
            await conn.query(
                'UPDATE project_invitations SET requested_role_code = ? WHERE LOWER(requested_role_code) = LOWER(?)',
                [roleName, existing.role_name]
            );
            await conn.query(
                'UPDATE project_invitations SET approved_role_code = ? WHERE LOWER(COALESCE(approved_role_code, \'\')) = LOWER(?)',
                [roleName, existing.role_name]
            );
        }

        if (nextPermissions && existing.role_name.toLowerCase() !== 'superadmin') {
            const validKeys = new Set(PERMISSION_CATALOG.map((p) => p.key));
            for (const [permKey, allowed] of Object.entries(nextPermissions)) {
                if (!validKeys.has(permKey)) continue;
                await conn.query(
                    `INSERT INTO role_permissions (role_name, permission_key, is_allowed)
                     VALUES (?, ?, ?)
                     ON DUPLICATE KEY UPDATE is_allowed = VALUES(is_allowed)`,
                    [roleName, permKey, allowed ? 1 : 0]
                );
            }
        }

        await conn.commit();

        await logActivity(db, {
            actorUserId: req.user.id,
            actorRole: req.user.role,
            action: 'PROJECT_ROLE_UPDATED',
            entityType: 'project_roles',
            entityId: Number(id),
            details: {
                previous_role_name: existing.role_name,
                role_name: roleName,
                description,
                is_active: isActive,
            },
            ipAddress: req.ip,
        });

        return res.json({ message: 'Role berhasil diperbarui.' });
    } catch (err) {
        await conn.rollback();
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Nama role sudah digunakan.' });
        }
        return res.status(500).json({ message: 'Gagal memperbarui role.', error: err.message });
    } finally {
        conn.release();
    }
});

router.delete('/roles/:id', async (req, res) => {
    const { id } = req.params;
    const conn = await db.getConnection();
    try {
        const [rows] = await conn.query(
            'SELECT role_name, COALESCE(is_system, 0) AS is_system FROM project_roles WHERE id = ? LIMIT 1',
            [Number(id)]
        );
        if (!rows.length) {
            return res.status(404).json({ message: 'Data role tidak ditemukan.' });
        }

        const roleName = rows[0].role_name;
        const protectedRole = Number(rows[0].is_system) === 1 || isSystemProtectedRole(roleName);
        if (protectedRole) {
            return res.status(403).json({
                message: `Role sistem "${roleName}" dilindungi dan tidak dapat dihapus agar sistem tetap aman.`,
            });
        }

        const [[memberUsage]] = await conn.query(
            `SELECT COUNT(*) AS cnt FROM project_members WHERE LOWER(role_code) = LOWER(?) AND status = 'active'`,
            [roleName]
        );
        const [[userUsage]] = await conn.query(
            `SELECT COUNT(*) AS cnt FROM users WHERE LOWER(COALESCE(posisi, '')) = LOWER(?) AND is_active = 1`,
            [roleName]
        );
        const [[invUsage]] = await conn.query(
            `SELECT COUNT(*) AS cnt FROM project_invitations WHERE LOWER(requested_role_code) = LOWER(?) AND status = 'Pending'`,
            [roleName]
        );

        const totalUsed =
            Number(memberUsage?.cnt || 0) +
            Number(userUsage?.cnt || 0) +
            Number(invUsage?.cnt || 0);

        if (totalUsed > 0) {
            return res.status(409).json({
                message: `Role "${roleName}" masih digunakan (${memberUsage?.cnt || 0} anggota proyek, ${userUsage?.cnt || 0} pengguna, ${invUsage?.cnt || 0} undangan pending). Pindahkan relasi pengguna atau nonaktifkan role terlebih dahulu.`,
            });
        }

        await conn.beginTransaction();
        await conn.query('DELETE FROM role_permissions WHERE LOWER(role_name) = LOWER(?)', [roleName]);
        await conn.query('DELETE FROM project_roles WHERE id = ?', [Number(id)]);
        await conn.commit();

        await logActivity(db, {
            actorUserId: req.user.id,
            actorRole: req.user.role,
            action: 'PROJECT_ROLE_DELETED',
            entityType: 'project_roles',
            entityId: Number(id),
            details: { role_name: roleName },
            ipAddress: req.ip,
        });
        return res.json({ message: `Role "${roleName}" berhasil dihapus.` });
    } catch (err) {
        await conn.rollback();
        return res.status(500).json({ message: 'Gagal menghapus role.', error: err.message });
    } finally {
        conn.release();
    }
});

module.exports = router;
