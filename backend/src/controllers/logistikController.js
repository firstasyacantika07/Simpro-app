const db = require('../config/db');
const { isSuperAdminRole } = require('../middleware/authMiddleware');
const { logActivity } = require('../services/invitationService');

async function listSuppliers(req, res) {
    try {
        const [rows] = await db.query(
            'SELECT id, nama_supplier, kontak, alamat, created_at FROM suppliers ORDER BY nama_supplier ASC'
        );
        return res.json({ data: rows });
    } catch (error) {
        if (error.code === 'ER_NO_SUCH_TABLE') {
            return res.json({ data: [] });
        }
        return res.status(500).json({
            message: 'Gagal memuat daftar supplier.',
            error: error.message,
        });
    }
}

async function createSupplierQuick(req, res) {
    const namaSupplier = String(req.body?.nama_supplier || '').trim();
    const kontak =
        req.body?.kontak !== undefined && String(req.body.kontak).trim() !== ''
            ? String(req.body.kontak).trim()
            : null;
    const alamat =
        req.body?.alamat !== undefined && String(req.body.alamat).trim() !== ''
            ? String(req.body.alamat).trim()
            : null;

    if (!namaSupplier) {
        return res.status(400).json({ message: 'Nama supplier wajib diisi.' });
    }

    try {
        const [result] = await db.query(
            'INSERT INTO suppliers (nama_supplier, kontak, alamat) VALUES (?, ?, ?)',
            [namaSupplier, kontak, alamat]
        );

        return res.status(201).json({
            id: result.insertId,
            data: {
                id: result.insertId,
                nama_supplier: namaSupplier,
                kontak,
                alamat,
            },
            message: `Supplier "${namaSupplier}" berhasil ditambahkan.`,
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Nama supplier sudah terdaftar.' });
        }
        return res.status(500).json({
            message: 'Gagal menambah supplier.',
            error: error.message,
        });
    }
}

function normalizeMaterialName(value) {
    return String(value || '')
        .trim()
        .replace(/\s+/g, ' ');
}

function escapeLikePattern(value) {
    return String(value || '').replace(/[!%_]/g, '!$&');
}

async function countMosUsageForMaterial(materialRow) {
    if (!materialRow) return 0;
    const kode = String(materialRow.kode_material || '').trim();
    const nama = String(materialRow.nama_material || '').trim();
    const satuan = String(materialRow.satuan || 'Unit').trim() || 'Unit';

    try {
        if (kode) {
            const [[row]] = await db.query(
                `SELECT COUNT(*) AS cnt
                 FROM mos
                 WHERE (
                     COALESCE(TRIM(kode_material), '') <> ''
                     AND LOWER(TRIM(kode_material)) = LOWER(?)
                 ) OR (
                     LOWER(TRIM(COALESCE(nama_material, ''))) = LOWER(?)
                     AND LOWER(COALESCE(NULLIF(TRIM(satuan), ''), 'unit')) = LOWER(?)
                 )`,
                [kode, nama, satuan]
            );
            return Number(row?.cnt || 0);
        }

        const [[row]] = await db.query(
            `SELECT COUNT(*) AS cnt
             FROM mos
             WHERE LOWER(TRIM(COALESCE(nama_material, ''))) = LOWER(?)
               AND LOWER(COALESCE(NULLIF(TRIM(satuan), ''), 'unit')) = LOWER(?)`,
            [nama, satuan]
        );
        return Number(row?.cnt || 0);
    } catch (error) {
        if (error.code === 'ER_NO_SUCH_TABLE' || error.code === 'ER_BAD_FIELD_ERROR') {
            return 0;
        }
        throw error;
    }
}

async function getMosMaterialSuggestions(req, res) {
    const rawProyekId = req.query?.proyek_id ?? req.query?.project_id ?? '';
    const proyekId = Number(rawProyekId);
    if (!rawProyekId || !Number.isInteger(proyekId) || proyekId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Parameter proyek_id yang valid wajib disertakan.',
        });
    }

    const q = normalizeMaterialName(req.query?.q ?? req.query?.query ?? req.query?.search ?? '');
    if (!q) {
        return res.json({ success: true, data: [] });
    }

    const rawLimit = Number(req.query?.limit);
    const limit = Number.isFinite(rawLimit)
        ? Math.trunc(Math.min(Math.max(rawLimit, 1), 10))
        : 10;
    const sqlFetchLimit = limit * 3;

    try {
        const escapedForLike = q.replace(/[\\%_]/g, '\\$&');
        const containsPattern = `%${escapedForLike}%`;

        const [rows] = await db.query(
            `SELECT
                MIN(id) AS id,
                proyek_id,
                MAX(COALESCE(NULLIF(TRIM(kode_material), ''), '')) AS kode_material,
                MAX(TRIM(nama_material)) AS nama_material,
                MAX(COALESCE(NULLIF(TRIM(satuan), ''), 'Unit')) AS satuan
             FROM mos
             WHERE proyek_id = ?
               AND nama_material IS NOT NULL
               AND TRIM(nama_material) <> ''
               AND (
                   LOWER(TRIM(nama_material)) LIKE LOWER(?)
                   OR LOWER(TRIM(COALESCE(kode_material, ''))) LIKE LOWER(?)
               )
             GROUP BY
                proyek_id,
                LOWER(TRIM(nama_material)),
                COALESCE(NULLIF(UPPER(TRIM(kode_material)), ''), ''),
                LOWER(COALESCE(NULLIF(TRIM(satuan), ''), 'Unit'))
             ORDER BY
                MAX(TRIM(nama_material)) ASC
             LIMIT ?`,
            [proyekId, containsPattern, containsPattern, sqlFetchLimit]
        );

        const dedupedMap = new Map();
        for (const row of rows) {
            const cleanName = normalizeMaterialName(row.nama_material);
            if (!cleanName) continue;
            const cleanCode = normalizeMaterialName(row.kode_material);
            const cleanSatuan = normalizeMaterialName(row.satuan) || 'Unit';
            const key = `${cleanName.toLowerCase()}::${cleanCode.toLowerCase()}::${cleanSatuan.toLowerCase()}`;

            if (!dedupedMap.has(key)) {
                dedupedMap.set(key, {
                    id: Number(row.id) || key,
                    proyek_id: Number(row.proyek_id) || proyekId,
                    nama_material: cleanName,
                    kode_material: cleanCode,
                    satuan: cleanSatuan,
                });
            }
        }

        const qLower = q.toLowerCase();
        const suggestions = Array.from(dedupedMap.values())
            .sort((a, b) => {
                const aStarts = a.nama_material.toLowerCase().startsWith(qLower) ? 0 : 1;
                const bStarts = b.nama_material.toLowerCase().startsWith(qLower) ? 0 : 1;
                if (aStarts !== bStarts) return aStarts - bStarts;
                const cmp = a.nama_material.localeCompare(b.nama_material, 'id');
                if (cmp !== 0) return cmp;
                return a.satuan.localeCompare(b.satuan, 'id');
            })
            .slice(0, limit);

        return res.json({ success: true, data: suggestions });
    } catch (error) {
        console.error('[getMosMaterialSuggestions ERROR]:', error);
        if (error.code === 'ER_NO_SUCH_TABLE') {
            return res.json({ success: true, data: [] });
        }
        return res.status(500).json({
            success: false,
            message: 'Gagal memuat saran material dari MOS.',
            error: error.message,
        });
    }
}

async function listMaterialMaster(req, res) {
    const q = normalizeMaterialName(req.query?.q ?? req.query?.query ?? req.query?.search ?? '');
    const kategoriFilter = String(req.query?.kategori ?? '').trim();
    const statusParam = String(req.query?.status ?? 'active').trim().toLowerCase();
    const paginated = String(req.query?.paginated ?? '') === '1';
    const includeUsage = String(req.query?.include_usage ?? '') === '1' || paginated;

    const hasLimit = req.query?.limit !== undefined && String(req.query.limit).trim() !== '';
    const limit = hasLimit ? Math.trunc(Math.min(Math.max(Number(req.query.limit) || 15, 1), 100)) : null;
    const page = Math.max(Math.trunc(Number(req.query?.page) || 1), 1);

    try {
        const conditions = [];
        const params = [];

        if (statusParam === 'inactive' || statusParam === 'archived') {
            conditions.push('(COALESCE(mm.is_active, 1) = 0 OR mm.deleted_at IS NOT NULL)');
        } else if (statusParam !== 'all') {
            conditions.push('COALESCE(mm.is_active, 1) = 1 AND mm.deleted_at IS NULL');
        }

        if (kategoriFilter && kategoriFilter.toLowerCase() !== 'all') {
            conditions.push("LOWER(TRIM(COALESCE(mm.kategori, ''))) = LOWER(?)");
            params.push(kategoriFilter);
        }

        if (q) {
            const escaped = `%${escapeLikePattern(q)}%`;
            conditions.push(
                "(LOWER(mm.nama_material) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(mm.kode_material, '')) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(mm.kategori, '')) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(mm.satuan, '')) LIKE LOWER(?) ESCAPE '!')"
            );
            params.push(escaped, escaped, escaped, escaped);
        }

        const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        if (paginated) {
            const pageLimit = limit || 10;
            const offset = (page - 1) * pageLimit;

            const [[countRow]] = await db.query(
                `SELECT COUNT(*) AS total FROM material_master mm ${whereSql}`,
                params
            );
            const total = Number(countRow?.total || 0);
            const totalPages = Math.max(Math.ceil(total / pageLimit), 1);

            const orderPrefix = q ? `${escapeLikePattern(q)}%` : '';
            const orderParams = q ? [orderPrefix, orderPrefix] : [];
            const orderSql = q
                ? `ORDER BY
                    CASE
                      WHEN LOWER(mm.nama_material) LIKE LOWER(?) ESCAPE '!' THEN 0
                      WHEN LOWER(COALESCE(mm.kode_material, '')) LIKE LOWER(?) ESCAPE '!' THEN 1
                      ELSE 2
                    END,
                    mm.nama_material ASC,
                    mm.id ASC`
                : 'ORDER BY COALESCE(mm.is_active, 1) DESC, mm.nama_material ASC, mm.id DESC';

            const usageSelect = includeUsage
                ? `, (
                    SELECT COUNT(*)
                    FROM mos m
                    WHERE (
                        COALESCE(TRIM(mm.kode_material), '') <> ''
                        AND COALESCE(TRIM(m.kode_material), '') <> ''
                        AND LOWER(TRIM(m.kode_material)) = LOWER(TRIM(mm.kode_material))
                    ) OR (
                        LOWER(TRIM(COALESCE(m.nama_material, ''))) = LOWER(TRIM(mm.nama_material))
                        AND LOWER(COALESCE(NULLIF(TRIM(m.satuan), ''), 'unit')) = LOWER(COALESCE(NULLIF(TRIM(mm.satuan), ''), 'unit'))
                    )
                  ) AS mos_usage_count`
                : '';

            const [rows] = await db.query(
                `SELECT mm.id, mm.kode_material, mm.nama_material, mm.satuan, mm.kategori,
                        mm.keterangan, COALESCE(mm.is_active, 1) AS is_active, mm.deleted_at,
                        mm.created_at, mm.updated_at${usageSelect}
                 FROM material_master mm
                 ${whereSql}
                 ${orderSql}
                 LIMIT ? OFFSET ?`,
                [...params, ...orderParams, pageLimit, offset]
            );

            const [catRows] = await db.query(
                `SELECT DISTINCT TRIM(kategori) AS kategori
                 FROM material_master
                 WHERE kategori IS NOT NULL AND TRIM(kategori) <> ''
                 ORDER BY kategori ASC`
            );

            return res.json({
                data: rows.map((r) => ({
                    ...r,
                    is_active: Number(r.is_active ?? 1) === 1 && !r.deleted_at,
                    mos_usage_count: Number(r.mos_usage_count || 0),
                })),
                pagination: {
                    page,
                    limit: pageLimit,
                    total,
                    totalPages,
                },
                categories: catRows.map((c) => c.kategori).filter(Boolean),
            });
        }

        if (q) {
            const prefixEscaped = `${escapeLikePattern(q)}%`;
            const finalLimit = limit || 15;
            const [masterRows] = await db.query(
                `SELECT mm.id, mm.kode_material, mm.nama_material, mm.satuan, mm.kategori,
                        mm.keterangan, COALESCE(mm.is_active, 1) AS is_active, mm.created_at
                 FROM material_master mm
                 ${whereSql}
                 ORDER BY
                   CASE
                     WHEN LOWER(mm.nama_material) LIKE LOWER(?) ESCAPE '!' THEN 0
                     WHEN LOWER(COALESCE(mm.kode_material, '')) LIKE LOWER(?) ESCAPE '!' THEN 1
                     ELSE 2
                   END,
                   mm.nama_material ASC,
                   mm.id ASC
                 LIMIT ?`,
                [...params, prefixEscaped, prefixEscaped, finalLimit]
            );

            // Audit & gabungkan saran material historis dari MOS yang belum tercatat di material_master (tanpa membuat duplikat atau memunculkan material nonaktif)
            const seenNames = new Set();
            const merged = [];

            for (const row of masterRows) {
                const normName = normalizeMaterialName(row.nama_material).toLowerCase();
                if (!normName || seenNames.has(normName)) continue;
                seenNames.add(normName);
                merged.push({
                    ...row,
                    nama_material: normalizeMaterialName(row.nama_material),
                    source: 'master',
                });
            }

            if (merged.length < finalLimit) {
                try {
                    const [allKnownMaster] = await db.query(
                        'SELECT nama_material FROM material_master'
                    );
                    const blockedOrMasterNames = new Set(
                        allKnownMaster.map((r) => normalizeMaterialName(r.nama_material).toLowerCase())
                    );

                    const escapedQ = `%${escapeLikePattern(q)}%`;
                    const [mosHistRows] = await db.query(
                        `SELECT MIN(TRIM(kode_material)) AS kode_material,
                                TRIM(nama_material) AS nama_material,
                                COALESCE(NULLIF(TRIM(satuan), ''), 'Unit') AS satuan
                         FROM mos
                         WHERE TRIM(COALESCE(nama_material, '')) <> ''
                           AND (
                               LOWER(nama_material) LIKE LOWER(?) ESCAPE '!'
                               OR LOWER(COALESCE(kode_material, '')) LIKE LOWER(?) ESCAPE '!'
                           )
                         GROUP BY LOWER(TRIM(nama_material)), LOWER(COALESCE(NULLIF(TRIM(satuan), ''), 'Unit'))
                         ORDER BY nama_material ASC
                         LIMIT ?`,
                        [escapedQ, escapedQ, finalLimit]
                    );

                    for (const h of mosHistRows) {
                        const cleanName = normalizeMaterialName(h.nama_material);
                        const normName = cleanName.toLowerCase();
                        if (!normName || blockedOrMasterNames.has(normName) || seenNames.has(normName)) {
                            continue;
                        }
                        seenNames.add(normName);
                        merged.push({
                            id: `mos-${normName}`,
                            kode_material: h.kode_material || '',
                            nama_material: cleanName,
                            satuan: normalizeMaterialName(h.satuan) || 'Unit',
                            kategori: 'Riwayat MOS',
                            keterangan: null,
                            is_active: 1,
                            source: 'mos_history',
                        });
                        if (merged.length >= finalLimit) break;
                    }
                } catch {
                    // Abaikan jika tabel mos belum tersedia (misal pada mock DB tertentu)
                }
            }

            const qLower = q.toLowerCase();
            merged.sort((a, b) => {
                const aStarts = a.nama_material.toLowerCase().startsWith(qLower) ? 0 : 1;
                const bStarts = b.nama_material.toLowerCase().startsWith(qLower) ? 0 : 1;
                if (aStarts !== bStarts) return aStarts - bStarts;
                return a.nama_material.localeCompare(b.nama_material, 'id');
            });

            return res.json({ data: merged.slice(0, finalLimit) });
        }

        const [rows] = await db.query(
            `SELECT mm.id, mm.kode_material, mm.nama_material, mm.satuan, mm.kategori,
                    mm.keterangan, COALESCE(mm.is_active, 1) AS is_active, mm.deleted_at, mm.created_at
             FROM material_master mm
             ${whereSql}
             ORDER BY mm.nama_material ASC, mm.id ASC${limit ? ' LIMIT ?' : ''}`,
            limit ? [...params, limit] : params
        );
        return res.json({ data: rows });
    } catch (error) {
        if (error.code === 'ER_NO_SUCH_TABLE') {
            return res.json({ data: [] });
        }
        return res.status(500).json({
            message: 'Gagal memuat master material.',
            error: error.message,
        });
    }
}

async function findActiveDuplicateMaterialByName(namaMaterial, excludeId = null) {
    const targetNorm = normalizeMaterialName(namaMaterial).toLowerCase();
    if (!targetNorm) return null;

    const sql = excludeId
        ? `SELECT id, kode_material, nama_material, satuan
           FROM material_master
           WHERE id <> ?
             AND COALESCE(is_active, 1) = 1
             AND deleted_at IS NULL`
        : `SELECT id, kode_material, nama_material, satuan
           FROM material_master
           WHERE COALESCE(is_active, 1) = 1
             AND deleted_at IS NULL`;
    const [rows] = await db.query(sql, excludeId ? [excludeId] : []);
    return (
        rows.find(
            (r) => normalizeMaterialName(r.nama_material).toLowerCase() === targetNorm
        ) || null
    );
}

async function createMaterialQuick(req, res) {
    const kodeMaterial = normalizeMaterialName(req.body?.kode_material);
    const namaMaterial = normalizeMaterialName(req.body?.nama_material);
    const satuan = normalizeMaterialName(req.body?.satuan || 'Unit') || 'Unit';
    const kategori =
        req.body?.kategori !== undefined && normalizeMaterialName(req.body.kategori) !== ''
            ? normalizeMaterialName(req.body.kategori)
            : null;
    const keterangan =
        req.body?.keterangan !== undefined && String(req.body.keterangan).trim() !== ''
            ? String(req.body.keterangan).trim()
            : null;

    if (!namaMaterial) {
        return res.status(400).json({ message: 'Nama material wajib diisi.' });
    }
    if (!satuan) {
        return res.status(400).json({ message: 'Satuan material wajib diisi.' });
    }

    const finalCode =
        kodeMaterial || `MAT-${Date.now().toString().slice(-6)}`;

    try {
        const dupByName = await findActiveDuplicateMaterialByName(namaMaterial);
        if (dupByName) {
            return res.status(409).json({
                message: `Material "${dupByName.nama_material}" (${dupByName.satuan}) sudah terdaftar pada master material.`,
                existing: dupByName,
            });
        }

        const [dupByCode] = await db.query(
            `SELECT id, kode_material, nama_material, satuan
             FROM material_master
             WHERE LOWER(TRIM(kode_material)) = LOWER(?)
             LIMIT 1`,
            [finalCode]
        );
        if (dupByCode.length > 0) {
            return res.status(409).json({
                message: `Kode material "${finalCode}" sudah digunakan oleh "${dupByCode[0].nama_material}".`,
                existing: dupByCode[0],
            });
        }

        const [result] = await db.query(
            `INSERT INTO material_master (kode_material, nama_material, satuan, kategori, keterangan, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
            [finalCode, namaMaterial, satuan, kategori, keterangan]
        );

        await logActivity(db, {
            actorUserId: req.user?.id,
            actorRole: req.user?.role || req.user?.posisi,
            action: 'MATERIAL_MASTER_CREATED',
            entityType: 'material_master',
            entityId: result.insertId,
            details: {
                kode_material: finalCode,
                nama_material: namaMaterial,
                satuan,
                kategori,
            },
            ipAddress: req.ip,
        });

        return res.status(201).json({
            id: result.insertId,
            data: {
                id: result.insertId,
                kode_material: finalCode,
                nama_material: namaMaterial,
                satuan,
                kategori,
                keterangan,
                is_active: true,
                mos_usage_count: 0,
            },
            message: `Material "${namaMaterial}" berhasil ditambahkan ke master.`,
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Kode material atau data material sudah terdaftar.' });
        }
        return res.status(500).json({
            message: 'Gagal menambah material master.',
            error: error.message,
        });
    }
}

async function updateMaterialMaster(req, res) {
    const materialId = Number(req.params.id);
    if (!Number.isInteger(materialId) || materialId <= 0) {
        return res.status(400).json({ message: 'ID material tidak valid.' });
    }

    const kodeMaterialInput =
        req.body?.kode_material !== undefined ? normalizeMaterialName(req.body.kode_material) : undefined;
    const namaMaterial = normalizeMaterialName(req.body?.nama_material);
    const satuan = normalizeMaterialName(req.body?.satuan);
    const kategori =
        req.body?.kategori !== undefined && normalizeMaterialName(req.body.kategori) !== ''
            ? normalizeMaterialName(req.body.kategori)
            : null;
    const keterangan =
        req.body?.keterangan !== undefined && String(req.body.keterangan).trim() !== ''
            ? String(req.body.keterangan).trim()
            : null;

    if (!namaMaterial) {
        return res.status(400).json({ message: 'Nama material wajib diisi.' });
    }
    if (!satuan) {
        return res.status(400).json({ message: 'Satuan material wajib diisi.' });
    }

    try {
        const [[existing]] = await db.query(
            `SELECT id, kode_material, nama_material, satuan, kategori, keterangan, COALESCE(is_active, 1) AS is_active, deleted_at
             FROM material_master
             WHERE id = ?
             LIMIT 1`,
            [materialId]
        );
        if (!existing) {
            return res.status(404).json({ message: 'Material tidak ditemukan.' });
        }

        const finalCode =
            kodeMaterialInput !== undefined
                ? kodeMaterialInput || existing.kode_material || `MAT-${Date.now().toString().slice(-6)}`
                : existing.kode_material;

        const dupIdentity = await findActiveDuplicateMaterialByName(namaMaterial, materialId);
        if (dupIdentity) {
            return res.status(409).json({
                message: `Material "${dupIdentity.nama_material}" (${dupIdentity.satuan}) sudah terdaftar pada master material.`,
            });
        }

        if (finalCode) {
            const [dupCode] = await db.query(
                `SELECT id, nama_material
                 FROM material_master
                 WHERE id <> ?
                   AND LOWER(TRIM(kode_material)) = LOWER(?)
                 LIMIT 1`,
                [materialId, finalCode]
            );
            if (dupCode.length > 0) {
                return res.status(409).json({
                    message: `Kode material "${finalCode}" sudah digunakan oleh "${dupCode[0].nama_material}".`,
                });
            }
        }

        await db.query(
            `UPDATE material_master
             SET kode_material = ?,
                 nama_material = ?,
                 satuan = ?,
                 kategori = ?,
                 keterangan = ?
             WHERE id = ?`,
            [finalCode, namaMaterial, satuan, kategori, keterangan, materialId]
        );

        const usageCount = await countMosUsageForMaterial({
            kode_material: finalCode,
            nama_material: namaMaterial,
            satuan,
        });

        await logActivity(db, {
            actorUserId: req.user?.id,
            actorRole: req.user?.role || req.user?.posisi,
            action: 'MATERIAL_MASTER_UPDATED',
            entityType: 'material_master',
            entityId: materialId,
            details: {
                before: {
                    kode_material: existing.kode_material,
                    nama_material: existing.nama_material,
                    satuan: existing.satuan,
                },
                after: {
                    kode_material: finalCode,
                    nama_material: namaMaterial,
                    satuan,
                    kategori,
                },
            },
            ipAddress: req.ip,
        });

        return res.json({
            data: {
                id: materialId,
                kode_material: finalCode,
                nama_material: namaMaterial,
                satuan,
                kategori,
                keterangan,
                is_active: Number(existing.is_active ?? 1) === 1 && !existing.deleted_at,
                mos_usage_count: usageCount,
            },
            message: `Material "${namaMaterial}" berhasil diperbarui.`,
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Kode material atau data material sudah terdaftar.' });
        }
        return res.status(500).json({
            message: 'Gagal memperbarui master material.',
            error: error.message,
        });
    }
}

async function deleteMaterialMaster(req, res) {
    const materialId = Number(req.params.id);
    if (!Number.isInteger(materialId) || materialId <= 0) {
        return res.status(400).json({ message: 'ID material tidak valid.' });
    }

    try {
        const [[existing]] = await db.query(
            `SELECT id, kode_material, nama_material, satuan, kategori, COALESCE(is_active, 1) AS is_active, deleted_at
             FROM material_master
             WHERE id = ?
             LIMIT 1`,
            [materialId]
        );
        if (!existing) {
            return res.status(404).json({ message: 'Material tidak ditemukan.' });
        }

        const usageCount = await countMosUsageForMaterial(existing);
        const forceSoft = String(req.query?.mode || '').trim().toLowerCase() === 'soft';

        if (usageCount > 0 || forceSoft) {
            await db.query(
                `UPDATE material_master
                 SET is_active = 0,
                     deleted_at = COALESCE(deleted_at, NOW())
                 WHERE id = ?`,
                [materialId]
            );

            await logActivity(db, {
                actorUserId: req.user?.id,
                actorRole: req.user?.role || req.user?.posisi,
                action: 'MATERIAL_MASTER_DEACTIVATED',
                entityType: 'material_master',
                entityId: materialId,
                details: {
                    nama_material: existing.nama_material,
                    kode_material: existing.kode_material,
                    mos_usage_count: usageCount,
                },
                ipAddress: req.ip,
            });

            return res.json({
                soft_deleted: true,
                mos_usage_count: usageCount,
                message:
                    usageCount > 0
                        ? `Material "${existing.nama_material}" telah dipakai pada ${usageCount} transaksi MOS sehingga dinonaktifkan agar histori transaksi tetap utuh.`
                        : `Material "${existing.nama_material}" berhasil dinonaktifkan.`,
            });
        }

        await db.query('DELETE FROM material_master WHERE id = ?', [materialId]);

        await logActivity(db, {
            actorUserId: req.user?.id,
            actorRole: req.user?.role || req.user?.posisi,
            action: 'MATERIAL_MASTER_DELETED',
            entityType: 'material_master',
            entityId: materialId,
            details: {
                nama_material: existing.nama_material,
                kode_material: existing.kode_material,
            },
            ipAddress: req.ip,
        });

        return res.json({
            soft_deleted: false,
            mos_usage_count: 0,
            message: `Material "${existing.nama_material}" berhasil dihapus dari master.`,
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal menghapus material.',
            error: error.message,
        });
    }
}

async function restoreMaterialMaster(req, res) {
    const materialId = Number(req.params.id);
    if (!Number.isInteger(materialId) || materialId <= 0) {
        return res.status(400).json({ message: 'ID material tidak valid.' });
    }

    try {
        const [[existing]] = await db.query(
            `SELECT id, kode_material, nama_material, satuan
             FROM material_master
             WHERE id = ?
             LIMIT 1`,
            [materialId]
        );
        if (!existing) {
            return res.status(404).json({ message: 'Material tidak ditemukan.' });
        }

        const [dupActive] = await db.query(
            `SELECT id
             FROM material_master
             WHERE id <> ?
               AND LOWER(TRIM(nama_material)) = LOWER(?)
               AND LOWER(TRIM(satuan)) = LOWER(?)
               AND COALESCE(is_active, 1) = 1
               AND deleted_at IS NULL
             LIMIT 1`,
            [materialId, existing.nama_material, existing.satuan]
        );
        if (dupActive.length > 0) {
            return res.status(409).json({
                message: `Tidak dapat mengaktifkan kembali karena material aktif "${existing.nama_material}" (${existing.satuan}) sudah tersedia.`,
            });
        }

        await db.query(
            `UPDATE material_master
             SET is_active = 1,
                 deleted_at = NULL
             WHERE id = ?`,
            [materialId]
        );

        await logActivity(db, {
            actorUserId: req.user?.id,
            actorRole: req.user?.role || req.user?.posisi,
            action: 'MATERIAL_MASTER_RESTORED',
            entityType: 'material_master',
            entityId: materialId,
            details: {
                nama_material: existing.nama_material,
                kode_material: existing.kode_material,
            },
            ipAddress: req.ip,
        });

        return res.json({
            message: `Material "${existing.nama_material}" berhasil diaktifkan kembali.`,
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal mengaktifkan kembali material.',
            error: error.message,
        });
    }
}

async function createIncomingBatch(req, res) {
    const proyekId = req.body?.proyek_id ? Number(req.body.proyek_id) : null;
    const tanggalMasuk =
        typeof req.body?.tanggal_masuk === 'string' && req.body.tanggal_masuk.trim() !== ''
            ? req.body.tanggal_masuk.trim()
            : new Date().toISOString().slice(0, 10);
    const noSuratJalan =
        typeof req.body?.no_surat_jalan === 'string' && req.body.no_surat_jalan.trim() !== ''
            ? req.body.no_surat_jalan.trim()
            : null;
    const supplierId = req.body?.supplier_id ? Number(req.body.supplier_id) : null;
    const namaSupplierInput =
        typeof req.body?.nama_supplier === 'string' && req.body.nama_supplier.trim() !== ''
            ? req.body.nama_supplier.trim()
            : null;
    const keterangan =
        typeof req.body?.keterangan === 'string' && req.body.keterangan.trim() !== ''
            ? req.body.keterangan.trim()
            : null;

    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!proyekId || items.length === 0) {
        return res.status(400).json({
            message: 'Proyek dan minimal satu item material wajib disertakan.',
        });
    }

    const validItems = items.filter(
        (it) => String(it?.nama_material || '').trim() !== '' && Number(it?.jumlah_masuk) > 0
    );

    if (validItems.length === 0) {
        return res.status(400).json({
            message: 'Pastikan setiap item memiliki nama material dan jumlah masuk lebih dari 0.',
        });
    }

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        let resolvedSupplierName = namaSupplierInput;
        if (supplierId && !resolvedSupplierName) {
            try {
                const [supRows] = await conn.query(
                    'SELECT nama_supplier FROM suppliers WHERE id = ? LIMIT 1',
                    [supplierId]
                );
                if (supRows.length > 0) {
                    resolvedSupplierName = supRows[0].nama_supplier;
                }
            } catch (e) {
                if (e.code !== 'ER_NO_SUCH_TABLE') throw e;
            }
        }

        const insertedIds = [];

        let existingProjectMos = [];
        try {
            const [mRows] = await conn.query(
                `SELECT TRIM(nama_material) AS nama_material,
                        NULLIF(TRIM(kode_material), '') AS kode_material,
                        COALESCE(NULLIF(TRIM(satuan), ''), 'Unit') AS satuan
                 FROM mos
                 WHERE proyek_id = ?
                   AND TRIM(COALESCE(nama_material, '')) <> ''
                 ORDER BY id DESC`,
                [proyekId]
            );
            existingProjectMos = mRows;
        } catch {
            existingProjectMos = [];
        }

        for (const item of validItems) {
            const rawName = normalizeMaterialName(item.nama_material);
            const rawSatuan = normalizeMaterialName(item.satuan);
            const matchedMos =
                existingProjectMos.find(
                    (m) =>
                        normalizeMaterialName(m.nama_material).toLowerCase() === rawName.toLowerCase() &&
                        (!rawSatuan ||
                            normalizeMaterialName(m.satuan).toLowerCase() === rawSatuan.toLowerCase())
                ) ||
                existingProjectMos.find(
                    (m) => normalizeMaterialName(m.nama_material).toLowerCase() === rawName.toLowerCase()
                );

            const kodeMat =
                typeof item.kode_material === 'string' && normalizeMaterialName(item.kode_material) !== ''
                    ? normalizeMaterialName(item.kode_material)
                    : matchedMos?.kode_material || null;
            const namaMat = matchedMos ? normalizeMaterialName(matchedMos.nama_material) : rawName;
            const satuan =
                rawSatuan !== ''
                    ? rawSatuan
                    : matchedMos?.satuan || 'Unit';
            const masukVal = Number(item.jumlah_masuk) || 0;
            const terpakaiVal = Math.max(Number(item.jumlah_terpakai) || 0, 0);
            const sisaVal = Math.max(masukVal - terpakaiVal, 0);

            let result;
            try {
                [result] = await conn.query(
                    `INSERT INTO mos (
              proyek_id,
              kode_material,
              nama_material,
              tanggal_masuk,
              tanggal_update,
              jumlah,
              jumlah_masuk,
              jumlah_terpakai,
              satuan,
              supplier_id,
              nama_supplier,
              no_surat_jalan,
              keterangan
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        proyekId,
                        kodeMat,
                        namaMat,
                        tanggalMasuk,
                        tanggalMasuk,
                        sisaVal,
                        masukVal,
                        terpakaiVal,
                        satuan,
                        supplierId,
                        resolvedSupplierName,
                        noSuratJalan,
                        keterangan,
                    ]
                );
            } catch (colErr) {
                if (colErr.code === 'ER_BAD_FIELD_ERROR') {
                    [result] = await conn.query(
                        `INSERT INTO mos (
                proyek_id,
                kode_material,
                nama_material,
                tanggal_masuk,
                tanggal_update,
                jumlah,
                jumlah_masuk,
                jumlah_terpakai,
                satuan
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            proyekId,
                            kodeMat,
                            namaMat,
                            tanggalMasuk,
                            tanggalMasuk,
                            sisaVal,
                            masukVal,
                            terpakaiVal,
                            satuan,
                        ]
                    );
                } else {
                    throw colErr;
                }
            }

            insertedIds.push(result.insertId);
        }

        await conn.commit();

        await logActivity(db, {
            actorUserId: req.user?.id,
            actorRole: req.user?.role || req.user?.posisi,
            action: 'MOS_INCOMING_BATCH_CREATED',
            entityType: 'mos',
            entityId: insertedIds[0] || null,
            projectId: proyekId,
            details: {
                items_count: insertedIds.length,
                no_surat_jalan: noSuratJalan,
                supplier: resolvedSupplierName,
            },
            ipAddress: req.ip,
        });

        return res.status(201).json({
            ids: insertedIds,
            count: insertedIds.length,
            message: `${insertedIds.length} transaksi penerimaan material berhasil dicatat.`,
        });
    } catch (error) {
        await conn.rollback();
        return res.status(500).json({
            message: 'Gagal menyimpan transaksi penerimaan material.',
            error: error.message,
        });
    } finally {
        conn.release();
    }
}

function buildMosProjectFilter(req, proyekId, conditions, params, alias = 'm') {
    const col = alias ? `${alias}.proyek_id` : 'proyek_id';
    if (proyekId) {
        conditions.push(`${col} = ?`);
        params.push(proyekId);
    } else if (!isSuperAdminRole(req.user?.role)) {
        conditions.push(`(
            ${col} IN (
                SELECT project_id FROM project_members WHERE user_id = ? AND status = 'active'
            ) OR ${col} IN (
                SELECT proyek_id FROM proyek_anggota
                WHERE (user_id = ? OR LOWER(email) = LOWER(?))
                  AND status IN ('active', 'accepted')
            )
        )`);
        params.push(req.user.id, req.user.id, String(req.user?.email || ''));
    }
}

async function getMosRecap(req, res) {
    const rawProyekId = req.query?.proyek_id ?? req.query?.project_id ?? '';
    const proyekId = String(rawProyekId).trim() !== '' ? Number(rawProyekId) : null;
    const dateFrom = String(req.query?.date_from ?? '').trim().slice(0, 10);
    const dateTo = String(req.query?.date_to ?? '').trim().slice(0, 10);
    const supplierFilter = String(req.query?.supplier_id ?? '').trim();
    const search = String(req.query?.q ?? req.query?.search ?? '').trim();
    const hasPagination =
        req.query?.page !== undefined || req.query?.limit !== undefined;
    const page = Math.max(1, Number(req.query?.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query?.limit) || 10));

    if (rawProyekId !== '' && (!Number.isInteger(proyekId) || proyekId <= 0)) {
        return res.status(400).json({ message: 'Parameter proyek_id tidak valid.' });
    }

    try {
        const conditions = [];
        const params = [];

        buildMosProjectFilter(req, proyekId, conditions, params, 'm');

        if (dateFrom) {
            conditions.push('COALESCE(m.tanggal_masuk, m.tanggal_update, DATE(m.created_at)) >= ?');
            params.push(dateFrom);
        }
        if (dateTo) {
            conditions.push('COALESCE(m.tanggal_masuk, m.tanggal_update, DATE(m.created_at)) <= ?');
            params.push(dateTo);
        }
        if (supplierFilter) {
            const supNum = Number(supplierFilter);
            if (Number.isInteger(supNum) && supNum > 0) {
                conditions.push('(m.supplier_id = ? OR LOWER(TRIM(COALESCE(m.nama_supplier, \'\'))) = LOWER(?))');
                params.push(supNum, supplierFilter);
            } else {
                conditions.push("LOWER(TRIM(COALESCE(m.nama_supplier, ''))) = LOWER(?)");
                params.push(supplierFilter);
            }
        }
        if (search) {
            const escaped = `%${escapeLikePattern(search)}%`;
            conditions.push(
                "(LOWER(m.nama_material) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(m.kode_material, '')) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(m.no_surat_jalan, '')) LIKE LOWER(?) ESCAPE '!')"
            );
            params.push(escaped, escaped, escaped);
        }

        const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const effectiveInExpr =
            'CASE WHEN m.jumlah_masuk IS NOT NULL AND m.jumlah_masuk > 0 THEN m.jumlah_masuk WHEN COALESCE(m.jumlah_masuk, 0) = 0 AND COALESCE(m.jumlah, 0) > 0 THEN m.jumlah ELSE COALESCE(m.jumlah_masuk, m.jumlah, 0) END';

        const [rows] = await db.query(
            `SELECT
                m.proyek_id,
                MAX(COALESCE(p.nama_proyek, CONCAT('Proyek #', m.proyek_id))) AS nama_proyek,
                COALESCE(NULLIF(MAX(TRIM(m.kode_material)), ''), '-') AS kode_material,
                MAX(TRIM(m.nama_material)) AS nama_material,
                COALESCE(NULLIF(MAX(TRIM(m.satuan)), ''), 'Unit') AS satuan,
                ROUND(SUM(${effectiveInExpr}), 2) AS total_jumlah_masuk,
                ROUND(SUM(COALESCE(m.jumlah_terpakai, 0)), 2) AS total_jumlah_terpakai,
                ROUND(GREATEST(SUM(${effectiveInExpr}) - SUM(COALESCE(m.jumlah_terpakai, 0)), 0), 2) AS total_sisa,
                COUNT(*) AS transaksi_count,
                MAX(COALESCE(m.tanggal_masuk, m.tanggal_update, DATE(m.created_at))) AS terakhir_masuk
             FROM mos m
             LEFT JOIN proyek p ON p.id = m.proyek_id
             ${whereSql}
             GROUP BY
                m.proyek_id,
                COALESCE(NULLIF(UPPER(TRIM(m.kode_material)), ''), ''),
                LOWER(TRIM(m.nama_material)),
                LOWER(COALESCE(NULLIF(TRIM(m.satuan), ''), 'unit'))
             ORDER BY nama_proyek ASC, nama_material ASC, satuan ASC`,
            params
        );

        const allData = rows.map((row) => ({
            key: `${row.proyek_id}::${row.kode_material}::${String(row.nama_material || '').toLowerCase()}::${String(row.satuan || 'Unit').toLowerCase()}`,
            proyek_id: Number(row.proyek_id),
            nama_proyek: row.nama_proyek,
            kode_material: row.kode_material || '-',
            nama_material: row.nama_material,
            satuan: row.satuan || 'Unit',
            total_jumlah_masuk: Number(row.total_jumlah_masuk || 0),
            total_jumlah_terpakai: Number(row.total_jumlah_terpakai || 0),
            total_sisa: Number(row.total_sisa || 0),
            transaksi_count: Number(row.transaksi_count || 0),
            terakhir_masuk: row.terakhir_masuk || null,
        }));

        if (hasPagination) {
            const total = allData.length;
            const totalPages = Math.max(1, Math.ceil(total / limit));
            const safePage = Math.min(page, totalPages);
            const offset = (safePage - 1) * limit;
            return res.json({
                data: allData.slice(offset, offset + limit),
                pagination: {
                    page: safePage,
                    limit,
                    total,
                    total_pages: totalPages,
                },
            });
        }

        return res.json({ data: allData });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal menghitung rekapitulasi MOS.',
            error: error.message,
        });
    }
}

async function getMosTransactions(req, res) {
    const rawProyekId = req.query?.proyek_id ?? req.query?.project_id ?? '';
    const proyekId = String(rawProyekId).trim() !== '' ? Number(rawProyekId) : null;
    const search = String(req.query?.q ?? req.query?.search ?? '').trim();
    const namaMaterialExact = normalizeMaterialName(req.query?.nama_material ?? '');
    const kodeMaterialExact = req.query?.kode_material !== undefined ? String(req.query.kode_material).trim() : null;
    const satuanExact = req.query?.satuan !== undefined ? normalizeMaterialName(req.query.satuan) : null;
    const dateFrom = String(req.query?.date_from ?? '').trim().slice(0, 10);
    const dateTo = String(req.query?.date_to ?? '').trim().slice(0, 10);
    const supplierFilter = String(req.query?.supplier_id ?? '').trim();
    const page = Math.max(1, Number(req.query?.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query?.limit) || 15));

    if (rawProyekId !== '' && (!Number.isInteger(proyekId) || proyekId <= 0)) {
        return res.status(400).json({ message: 'Parameter proyek_id tidak valid.' });
    }

    try {
        const conditions = [];
        const params = [];

        buildMosProjectFilter(req, proyekId, conditions, params, 'm');

        if (namaMaterialExact) {
            conditions.push("LOWER(TRIM(COALESCE(m.nama_material, ''))) = LOWER(?)");
            params.push(namaMaterialExact);
        }
        if (kodeMaterialExact !== null && kodeMaterialExact !== '') {
            if (kodeMaterialExact === '-') {
                conditions.push("COALESCE(NULLIF(TRIM(m.kode_material), ''), '-') = '-'");
            } else {
                conditions.push("UPPER(TRIM(COALESCE(m.kode_material, ''))) = UPPER(?)");
                params.push(kodeMaterialExact);
            }
        }
        if (satuanExact) {
            conditions.push("LOWER(COALESCE(NULLIF(TRIM(m.satuan), ''), 'Unit')) = LOWER(?)");
            params.push(satuanExact);
        }
        if (dateFrom) {
            conditions.push('COALESCE(m.tanggal_masuk, m.tanggal_update, DATE(m.created_at)) >= ?');
            params.push(dateFrom);
        }
        if (dateTo) {
            conditions.push('COALESCE(m.tanggal_masuk, m.tanggal_update, DATE(m.created_at)) <= ?');
            params.push(dateTo);
        }
        if (supplierFilter) {
            const supNum = Number(supplierFilter);
            if (Number.isInteger(supNum) && supNum > 0) {
                conditions.push("(m.supplier_id = ? OR LOWER(TRIM(COALESCE(m.nama_supplier, ''))) = LOWER(?))");
                params.push(supNum, supplierFilter);
            } else {
                conditions.push("LOWER(TRIM(COALESCE(m.nama_supplier, ''))) = LOWER(?)");
                params.push(supplierFilter);
            }
        }
        if (search) {
            const escaped = `%${escapeLikePattern(search)}%`;
            conditions.push(
                "(LOWER(COALESCE(m.nama_material, '')) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(m.kode_material, '')) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(m.no_surat_jalan, '')) LIKE LOWER(?) ESCAPE '!' OR LOWER(COALESCE(m.nama_supplier, '')) LIKE LOWER(?) ESCAPE '!')"
            );
            params.push(escaped, escaped, escaped, escaped);
        }

        const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const [[countRow]] = await db.query(
            `SELECT COUNT(*) AS total FROM mos m ${whereSql}`,
            params
        );
        const total = Number(countRow?.total || 0);
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const safePage = Math.min(page, totalPages);
        const offset = (safePage - 1) * limit;

        let rows = [];
        try {
            const [resRows] = await db.query(
                `SELECT
                    m.id,
                    m.proyek_id,
                    COALESCE(p.nama_proyek, CONCAT('Proyek #', m.proyek_id)) AS nama_proyek,
                    m.kode_material,
                    m.nama_material,
                    m.tanggal_masuk,
                    m.tanggal_update,
                    m.jumlah,
                    m.jumlah_masuk,
                    m.jumlah_terpakai,
                    m.satuan,
                    m.supplier_id,
                    m.nama_supplier,
                    m.no_surat_jalan,
                    m.keterangan,
                    m.created_at,
                    m.updated_at
                 FROM mos m
                 LEFT JOIN proyek p ON p.id = m.proyek_id
                 ${whereSql}
                 ORDER BY COALESCE(m.tanggal_masuk, m.tanggal_update, DATE(m.created_at)) DESC, m.id DESC
                 LIMIT ? OFFSET ?`,
                [...params, limit, offset]
            );
            rows = resRows;
        } catch (colErr) {
            if (colErr.code === 'ER_BAD_FIELD_ERROR') {
                const [fallbackRows] = await db.query(
                    `SELECT
                        m.id,
                        m.proyek_id,
                        COALESCE(p.nama_proyek, CONCAT('Proyek #', m.proyek_id)) AS nama_proyek,
                        m.kode_material,
                        m.nama_material,
                        m.tanggal_masuk,
                        m.tanggal_update,
                        m.jumlah,
                        m.jumlah_masuk,
                        m.jumlah_terpakai,
                        m.satuan,
                        m.created_at,
                        m.updated_at
                     FROM mos m
                     LEFT JOIN proyek p ON p.id = m.proyek_id
                     ${whereSql}
                     ORDER BY COALESCE(m.tanggal_masuk, m.tanggal_update, DATE(m.created_at)) DESC, m.id DESC
                     LIMIT ? OFFSET ?`,
                    [...params, limit, offset]
                );
                rows = fallbackRows;
            } else {
                throw colErr;
            }
        }

        const data = rows.map((row) => {
            const masuk = Number(
                row.jumlah_masuk !== null && row.jumlah_masuk !== undefined && Number(row.jumlah_masuk) > 0
                    ? row.jumlah_masuk
                    : row.jumlah_masuk === 0 && Number(row.jumlah || 0) > 0
                      ? row.jumlah
                      : row.jumlah_masuk ?? row.jumlah ?? 0
            );
            const terpakai = Number(row.jumlah_terpakai || 0);
            const sisa = Number(Math.max(masuk - terpakai, 0).toFixed(2));
            return {
                ...row,
                proyek_id: Number(row.proyek_id),
                jumlah_masuk: Number.isFinite(masuk) ? Number(masuk.toFixed(2)) : 0,
                jumlah_terpakai: Number.isFinite(terpakai) ? Number(terpakai.toFixed(2)) : 0,
                jumlah: Number.isFinite(sisa) ? sisa : 0,
                sisa,
                satuan: row.satuan || 'Unit',
            };
        });

        return res.json({
            data,
            pagination: {
                page: safePage,
                limit,
                total,
                total_pages: totalPages,
            },
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal memuat daftar transaksi MOS.',
            error: error.message,
        });
    }
}

function toIsoDateString(value) {
    if (!value) return null;
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        const y = value.getFullYear();
        const m = String(value.getMonth() + 1).padStart(2, '0');
        const d = String(value.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    const str = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
        const y = parsed.getFullYear();
        const m = String(parsed.getMonth() + 1).padStart(2, '0');
        const d = String(parsed.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    return str.slice(0, 10);
}

async function updateMosTransaction(req, res) {
    const mosId = Number(req.params.id);
    if (!Number.isInteger(mosId) || mosId <= 0) {
        return res.status(400).json({ message: 'ID transaksi MOS tidak valid.' });
    }

    try {
        const [[existing]] = await db.query('SELECT * FROM mos WHERE id = ? LIMIT 1', [mosId]);
        if (!existing) {
            return res.status(404).json({ message: 'Data transaksi MOS tidak ditemukan.' });
        }

        const targetProyekId =
            req.body?.proyek_id !== undefined && String(req.body.proyek_id).trim() !== ''
                ? Number(req.body.proyek_id)
                : Number(existing.proyek_id);

        if (!Number.isInteger(targetProyekId) || targetProyekId <= 0) {
            return res.status(400).json({ message: 'Proyek tujuan tidak valid.' });
        }

        if (targetProyekId !== Number(existing.proyek_id)) {
            const [[targetProj]] = await db.query(
                'SELECT id, deleted_at FROM proyek WHERE id = ? LIMIT 1',
                [targetProyekId]
            );
            if (!targetProj || targetProj.deleted_at) {
                return res.status(404).json({ message: 'Proyek tujuan tidak ditemukan.' });
            }
            if (!isSuperAdminRole(req.user?.role)) {
                const [[memberCheck]] = await db.query(
                    `SELECT 1 AS ok FROM (
                        SELECT project_id AS pid FROM project_members WHERE user_id = ? AND status = 'active' AND project_id = ?
                        UNION
                        SELECT proyek_id AS pid FROM proyek_anggota WHERE (user_id = ? OR LOWER(email) = LOWER(?)) AND status IN ('active', 'accepted') AND proyek_id = ?
                    ) AS m LIMIT 1`,
                    [
                        req.user.id,
                        targetProyekId,
                        req.user.id,
                        String(req.user?.email || ''),
                        targetProyekId,
                    ]
                );
                if (!memberCheck) {
                    return res.status(403).json({
                        message: 'Anda tidak memiliki akses ke proyek tujuan.',
                    });
                }
            }
        }

        const namaMaterial =
            req.body?.nama_material !== undefined
                ? normalizeMaterialName(req.body.nama_material)
                : normalizeMaterialName(existing.nama_material);
        if (!namaMaterial) {
            return res.status(400).json({ message: 'Nama material wajib diisi.' });
        }

        const kodeMaterial =
            req.body?.kode_material !== undefined
                ? normalizeMaterialName(req.body.kode_material) || null
                : existing.kode_material || null;

        const satuan =
            req.body?.satuan !== undefined
                ? normalizeMaterialName(req.body.satuan) || 'Unit'
                : normalizeMaterialName(existing.satuan) || 'Unit';

        const fallbackMasuk = Number(existing.jumlah_masuk ?? existing.jumlah ?? 0);
        const rawMasuk =
            req.body?.jumlah_masuk !== undefined && String(req.body.jumlah_masuk).trim() !== ''
                ? Number(req.body.jumlah_masuk)
                : fallbackMasuk;
        if (!Number.isFinite(rawMasuk) || rawMasuk <= 0) {
            return res.status(400).json({ message: 'Jumlah masuk harus lebih dari 0.' });
        }

        const rawTerpakai =
            req.body?.jumlah_terpakai !== undefined && String(req.body.jumlah_terpakai).trim() !== ''
                ? Number(req.body.jumlah_terpakai)
                : Number(existing.jumlah_terpakai || 0);
        if (!Number.isFinite(rawTerpakai) || rawTerpakai < 0) {
            return res.status(400).json({ message: 'Jumlah terpakai tidak valid.' });
        }
        if (rawTerpakai > rawMasuk) {
            return res.status(400).json({
                message: `Jumlah terpakai (${rawTerpakai}) tidak boleh melebihi jumlah masuk (${rawMasuk}).`,
            });
        }

        const masukVal = Number(rawMasuk.toFixed(2));
        const terpakaiVal = Number(rawTerpakai.toFixed(2));
        const sisaVal = Number(Math.max(masukVal - terpakaiVal, 0).toFixed(2));

        const existingTanggal = existing.tanggal_masuk || existing.tanggal_update;
        const defaultDate =
            toIsoDateString(existingTanggal) || new Date().toISOString().slice(0, 10);
        const tanggalMasuk =
            req.body?.tanggal_masuk !== undefined && String(req.body.tanggal_masuk).trim() !== ''
                ? toIsoDateString(req.body.tanggal_masuk)
                : defaultDate;
        const tanggalUpdate =
            req.body?.tanggal_update !== undefined && String(req.body.tanggal_update).trim() !== ''
                ? toIsoDateString(req.body.tanggal_update)
                : tanggalMasuk;

        if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalMasuk)) {
            return res.status(400).json({ message: 'Format tanggal masuk tidak valid (YYYY-MM-DD).' });
        }

        const hasSupplierIdField = req.body && Object.prototype.hasOwnProperty.call(req.body, 'supplier_id');
        const supplierId = hasSupplierIdField
            ? req.body.supplier_id
                ? Number(req.body.supplier_id)
                : null
            : existing.supplier_id ?? null;

        let resolvedSupplierName =
            req.body && Object.prototype.hasOwnProperty.call(req.body, 'nama_supplier')
                ? String(req.body.nama_supplier || '').trim() || null
                : hasSupplierIdField
                  ? null
                  : existing.nama_supplier ?? null;

        if (supplierId && !resolvedSupplierName) {
            try {
                const [supRows] = await db.query(
                    'SELECT nama_supplier FROM suppliers WHERE id = ? LIMIT 1',
                    [supplierId]
                );
                if (supRows.length > 0) {
                    resolvedSupplierName = supRows[0].nama_supplier;
                }
            } catch (e) {
                if (e.code !== 'ER_NO_SUCH_TABLE') throw e;
            }
        }

        const noSuratJalan =
            req.body && Object.prototype.hasOwnProperty.call(req.body, 'no_surat_jalan')
                ? String(req.body.no_surat_jalan || '').trim() || null
                : existing.no_surat_jalan ?? null;

        const keterangan =
            req.body && Object.prototype.hasOwnProperty.call(req.body, 'keterangan')
                ? String(req.body.keterangan || '').trim() || null
                : existing.keterangan ?? null;

        try {
            await db.query(
                `UPDATE mos
                 SET proyek_id = ?,
                     kode_material = ?,
                     nama_material = ?,
                     tanggal_masuk = ?,
                     tanggal_update = ?,
                     jumlah = ?,
                     jumlah_masuk = ?,
                     jumlah_terpakai = ?,
                     satuan = ?,
                     supplier_id = ?,
                     nama_supplier = ?,
                     no_surat_jalan = ?,
                     keterangan = ?
                 WHERE id = ?`,
                [
                    targetProyekId,
                    kodeMaterial,
                    namaMaterial,
                    tanggalMasuk,
                    tanggalUpdate,
                    sisaVal,
                    masukVal,
                    terpakaiVal,
                    satuan,
                    supplierId,
                    resolvedSupplierName,
                    noSuratJalan,
                    keterangan,
                    mosId,
                ]
            );
        } catch (colErr) {
            if (colErr.code === 'ER_BAD_FIELD_ERROR') {
                await db.query(
                    `UPDATE mos
                     SET proyek_id = ?,
                         kode_material = ?,
                         nama_material = ?,
                         tanggal_masuk = ?,
                         tanggal_update = ?,
                         jumlah = ?,
                         jumlah_masuk = ?,
                         jumlah_terpakai = ?,
                         satuan = ?
                     WHERE id = ?`,
                    [
                        targetProyekId,
                        kodeMaterial,
                        namaMaterial,
                        tanggalMasuk,
                        tanggalUpdate,
                        sisaVal,
                        masukVal,
                        terpakaiVal,
                        satuan,
                        mosId,
                    ]
                );
            } else {
                throw colErr;
            }
        }

        await logActivity(db, {
            actorUserId: req.user?.id,
            actorRole: req.user?.role || req.user?.posisi,
            action: 'MOS_TRANSACTION_UPDATED',
            entityType: 'mos',
            entityId: mosId,
            projectId: targetProyekId,
            details: {
                nama_material: namaMaterial,
                kode_material: kodeMaterial,
                jumlah_masuk: masukVal,
                jumlah_terpakai: terpakaiVal,
                sisa: sisaVal,
                satuan,
            },
            ipAddress: req.ip,
        });

        const [[updatedRow]] = await db.query(
            `SELECT m.*, COALESCE(p.nama_proyek, CONCAT('Proyek #', m.proyek_id)) AS nama_proyek
             FROM mos m
             LEFT JOIN proyek p ON p.id = m.proyek_id
             WHERE m.id = ?
             LIMIT 1`,
            [mosId]
        );

        return res.json({
            data: updatedRow || {
                id: mosId,
                proyek_id: targetProyekId,
                kode_material: kodeMaterial,
                nama_material: namaMaterial,
                tanggal_masuk: tanggalMasuk,
                tanggal_update: tanggalUpdate,
                jumlah: sisaVal,
                jumlah_masuk: masukVal,
                jumlah_terpakai: terpakaiVal,
                satuan,
                supplier_id: supplierId,
                nama_supplier: resolvedSupplierName,
                no_surat_jalan: noSuratJalan,
                keterangan,
            },
            message: `Transaksi material "${namaMaterial}" berhasil diperbarui.`,
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal memperbarui transaksi material MOS.',
            error: error.message,
        });
    }
}

async function deleteMosTransaction(req, res) {
    const mosId = Number(req.params.id);
    if (!Number.isInteger(mosId) || mosId <= 0) {
        return res.status(400).json({ message: 'ID transaksi MOS tidak valid.' });
    }

    try {
        const [[existing]] = await db.query('SELECT * FROM mos WHERE id = ? LIMIT 1', [mosId]);
        if (!existing) {
            return res.status(404).json({ message: 'Data transaksi MOS tidak ditemukan.' });
        }

        const terpakaiVal = Number(existing.jumlah_terpakai || 0);
        if (terpakaiVal > 0) {
            return res.status(409).json({
                code: 'MOS_USAGE_EXISTS',
                message: `Data material "${existing.nama_material}" (#${mosId}) sudah memiliki pemakaian tercatat sebesar ${terpakaiVal} ${existing.satuan || 'Unit'} pada laporan sehingga tidak dapat dihapus permanen. Gunakan tombol Edit untuk menyesuaikan data.`,
            });
        }

        await db.query('DELETE FROM mos WHERE id = ?', [mosId]);

        await logActivity(db, {
            actorUserId: req.user?.id,
            actorRole: req.user?.role || req.user?.posisi,
            action: 'MOS_TRANSACTION_DELETED',
            entityType: 'mos',
            entityId: mosId,
            projectId: Number(existing.proyek_id),
            details: {
                nama_material: existing.nama_material,
                kode_material: existing.kode_material,
                jumlah_masuk: Number(existing.jumlah_masuk ?? existing.jumlah ?? 0),
                jumlah_terpakai: Number(existing.jumlah_terpakai || 0),
                satuan: existing.satuan || 'Unit',
            },
            ipAddress: req.ip,
        });

        return res.json({
            deleted_id: mosId,
            message: `Transaksi material "${existing.nama_material}" (#${mosId}) berhasil dihapus.`,
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal menghapus transaksi material MOS.',
            error: error.message,
        });
    }
}

module.exports = {
    listSuppliers,
    createSupplierQuick,
    getMosMaterialSuggestions,
    listMaterialMaster,
    createMaterialQuick,
    updateMaterialMaster,
    deleteMaterialMaster,
    restoreMaterialMaster,
    createIncomingBatch,
    getMosRecap,
    getMosTransactions,
    updateMosTransaction,
    deleteMosTransaction,
};