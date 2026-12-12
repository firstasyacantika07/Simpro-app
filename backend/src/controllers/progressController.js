const fs = require('fs/promises');
const db = require('../config/db');
const { isSuperAdminRole } = require('../middleware/authMiddleware');
const {
    MAX_FILES_PER_REQUEST,
    resolveSafeUploadPath,
    processAndSaveReportImage,
    deleteStoredImageFiles,
} = require('../services/imageOptimizationService');

function mapProgressImageRow(img) {
    return {
        id: img.id,
        progress_id: img.progress_id,
        proyek_id: img.proyek_id,
        original_name: img.original_name,
        mime_type: img.mime_type,
        original_size: Number(img.original_size || 0),
        file_size: Number(img.file_size || 0),
        thumb_size: Number(img.thumb_size || 0),
        width: img.width ? Number(img.width) : null,
        height: img.height ? Number(img.height) : null,
        thumb_url: `/api/progress/images/${img.id}/file?variant=thumb`,
        full_url: `/api/progress/images/${img.id}/file?variant=full`,
        created_at: img.created_at,
    };
}

async function attachProgressImages(rows) {
    if (!Array.isArray(rows) || rows.length === 0) {
        return Array.isArray(rows) ? rows : [];
    }

    const ids = [...new Set(rows.map((r) => Number(r.id)).filter((id) => Number.isInteger(id) && id > 0))];
    if (ids.length === 0) {
        return rows.map((r) => ({ ...r, images: [] }));
    }

    try {
        const placeholders = ids.map(() => '?').join(',');
        const [imageRows] = await db.query(
            `SELECT id, progress_id, proyek_id, original_name, mime_type,
                    original_size, file_size, thumb_size, width, height, created_at
             FROM progress_images
             WHERE progress_id IN (${placeholders})
             ORDER BY id ASC`,
            ids
        );

        const byProgressId = new Map();
        for (const img of imageRows) {
            const mapped = mapProgressImageRow(img);
            const list = byProgressId.get(img.progress_id) || [];
            list.push(mapped);
            byProgressId.set(img.progress_id, list);
        }

        return rows.map((row) => ({
            ...row,
            images: byProgressId.get(row.id) || [],
        }));
    } catch (err) {
        if (err?.code === 'ER_NO_SUCH_TABLE') {
            return rows.map((row) => ({ ...row, images: [] }));
        }
        throw err;
    }
}

async function syncProgressDokumentasiMarker(progressId) {
    try {
        const [progRows] = await db.query(
            'SELECT id, dokumentasi FROM progress_harian WHERE id = ? LIMIT 1',
            [progressId]
        );
        if (progRows.length === 0) return;

        const currentDok = String(progRows[0].dokumentasi || '').trim();
        const [imgRows] = await db.query(
            'SELECT id FROM progress_images WHERE progress_id = ? ORDER BY id ASC LIMIT 1',
            [progressId]
        );

        if (imgRows.length > 0) {
            if (!currentDok || currentDok.startsWith('/api/progress/images/')) {
                await db.query(
                    'UPDATE progress_harian SET dokumentasi = ? WHERE id = ?',
                    [`/api/progress/images/${imgRows[0].id}/file?variant=thumb`, progressId]
                );
            }
        } else if (currentDok.startsWith('/api/progress/images/')) {
            await db.query(
                'UPDATE progress_harian SET dokumentasi = NULL WHERE id = ?',
                [progressId]
            );
        }
    } catch (err) {
        if (err?.code !== 'ER_NO_SUCH_TABLE') {
            console.warn('[SYNC PROGRESS IMAGE MARKER WARN]:', err.message);
        }
    }
}

async function syncBuildingAndProjectProgress(proyekId, bangunanId) {
    if (!proyekId) return;

    if (bangunanId) {
        const [sumRows] = await db.query(
            `SELECT ROUND(
                        LEAST(100, GREATEST(0, COALESCE(SUM(bobot_realisasi), 0))),
                        2
                    ) AS total_progres
             FROM progress_harian
             WHERE proyek_id = ?
               AND bangunan_id = ?
               AND COALESCE(status, 'submitted') = 'submitted'`,
            [proyekId, bangunanId]
        );

        const buildingProgress = Number(sumRows?.[0]?.total_progres || 0);

        await db.query(
            `UPDATE proyek_bangunan
             SET persentase_progres = ?
             WHERE id = ? AND proyek_id = ?`,
            [buildingProgress, bangunanId, proyekId]
        );
    }

    const [buildings] = await db.query(
        `SELECT persentase_progres
         FROM proyek_bangunan
         WHERE proyek_id = ?`,
        [proyekId]
    );

    if (buildings.length > 0) {
        const total = buildings.reduce(
            (sum, row) => sum + (Number(row.persentase_progres) || 0),
            0
        );
        const avgProgress = Number(
            Math.min(100, Math.max(0, total / buildings.length)).toFixed(2)
        );
        await db.query(
            `UPDATE proyek
             SET persentase_progres = ?
             WHERE id = ?`,
            [avgProgress, proyekId]
        );
    }
}

async function resolveNamaBangunan(proyekId, bangunanId, rawNamaBangunan) {
    const trimmed =
        typeof rawNamaBangunan === 'string' && rawNamaBangunan.trim() !== ''
            ? rawNamaBangunan.trim()
            : null;

    if (bangunanId) {
        const [rows] = await db.query(
            `SELECT nama_bangunan
             FROM proyek_bangunan
             WHERE id = ? AND proyek_id = ?
             LIMIT 1`,
            [bangunanId, proyekId]
        );
        if (rows.length > 0) {
            return rows[0].nama_bangunan;
        }
    }

    return trimmed;
}

async function recordProgressRevision(connOrDb, payload) {
    try {
        const [revRows] = await connOrDb.query(
            `SELECT COALESCE(MAX(revision_no), 0) AS max_rev
             FROM progress_revisions
             WHERE progress_id = ?`,
            [payload.progressId]
        );
        const nextRev = Number(revRows?.[0]?.max_rev || 0) + 1;

        await connOrDb.query(
            `INSERT INTO progress_revisions (
                progress_id,
                revision_no,
                status_snapshot,
                bobot_realisasi,
                uraian_pekerjaan,
                catatan,
                cuaca,
                revision_note,
                revised_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                payload.progressId,
                nextRev,
                payload.statusSnapshot || 'submitted',
                payload.bobotRealisasi || 0,
                payload.uraianPekerjaan || null,
                payload.catatan || null,
                payload.cuaca || null,
                payload.revisionNote || null,
                payload.revisedBy || null,
            ]
        );
        return nextRev;
    } catch (err) {
        // Jika tabel progress_revisions belum dibuat, jangan gagalkan operasi utama
        if (err.code === 'ER_NO_SUCH_TABLE') return 0;
        throw err;
    }
}

// GET /progress (opsional ?proyek_id=... atau ?bangunan_id=...)
const getAllProgress = async (req, res) => {
    const { proyek_id, bangunan_id, status } = req.query;

    try {
        const conditions = [];
        const params = [];

        if (proyek_id) {
            conditions.push('ph.proyek_id = ?');
            params.push(proyek_id);
        } else if (!isSuperAdminRole(req.user?.role)) {
            conditions.push(`ph.proyek_id IN (
                SELECT project_id FROM project_members WHERE user_id = ? AND status = 'active'
            )`);
            params.push(req.user.id);
        }
        if (bangunan_id) {
            conditions.push('ph.bangunan_id = ?');
            params.push(bangunan_id);
        }
        if (status && ['draft', 'submitted'].includes(String(status).toLowerCase())) {
            conditions.push('COALESCE(ph.status, \'submitted\') = ?');
            params.push(String(status).toLowerCase());
        }

        const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        const [rows] = await db.query(
            `SELECT ph.id,
                    ph.proyek_id,
                    ph.bangunan_id,
                    COALESCE(ph.nama_bangunan, pb.nama_bangunan) AS nama_bangunan,
                    COALESCE(ph.pelaksana, u.nama) AS pelaksana,
                    ph.uraian_pekerjaan,
                    ph.tanggal_laporan,
                    ph.bobot_realisasi,
                    ph.catatan,
                    ph.catatan AS kendala,
                    ph.cuaca,
                    ph.dokumentasi,
                    COALESCE(ph.status, 'submitted') AS status,
                    COALESCE(ph.revision_count, 0) AS revision_count,
                    ph.created_by,
                    u.nama AS dibuat_oleh,
                    ph.created_at,
                    ph.updated_at
             FROM progress_harian ph
             LEFT JOIN proyek_bangunan pb ON pb.id = ph.bangunan_id
             LEFT JOIN users u ON u.id = ph.created_by
             ${whereSql}
             ORDER BY ph.tanggal_laporan DESC, ph.id DESC`,
            params
        );

        const enrichedRows = await attachProgressImages(rows);
        res.json(enrichedRows);
    } catch (error) {
        res.status(500).json({
            message: 'Gagal memuat laporan progress harian',
            error: error.message,
        });
    }
};

// GET /progress/:id/revisions
const getProgressRevisions = async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await db.query(
            `SELECT pr.*, u.nama AS direvisi_oleh
             FROM progress_revisions pr
             LEFT JOIN users u ON u.id = pr.revised_by
             WHERE pr.progress_id = ?
             ORDER BY pr.revision_no DESC, pr.id DESC`,
            [id]
        );
        return res.json({ data: rows });
    } catch (error) {
        if (error.code === 'ER_NO_SUCH_TABLE') {
            return res.json({ data: [] });
        }
        return res.status(500).json({
            message: 'Gagal memuat histori revisi laporan',
            error: error.message,
        });
    }
};

// POST /progress
const createProgress = async (req, res) => {
    const proyekId = req.body?.proyek_id ? Number(req.body.proyek_id) : null;
    const bangunanId =
        req.body?.bangunan_id !== undefined &&
            req.body?.bangunan_id !== null &&
            String(req.body.bangunan_id).trim() !== ''
            ? Number(req.body.bangunan_id)
            : null;

    const pelaksana =
        typeof req.body?.pelaksana === 'string' && req.body.pelaksana.trim() !== ''
            ? req.body.pelaksana.trim()
            : req.user?.nama || null;

    const uraianPekerjaan =
        typeof req.body?.uraian_pekerjaan === 'string' ? req.body.uraian_pekerjaan.trim() : '';
    const tanggalLaporan =
        typeof req.body?.tanggal_laporan === 'string' && req.body.tanggal_laporan.trim() !== ''
            ? req.body.tanggal_laporan.trim()
            : new Date().toISOString().split('T')[0];

    const bobotRealisasi = Math.min(
        Math.max(Number(req.body?.bobot_realisasi) || 0, 0),
        100
    );

    const rawCatatan = req.body?.catatan ?? req.body?.kendala ?? null;
    const catatan =
        typeof rawCatatan === 'string' && rawCatatan.trim() !== '' ? rawCatatan.trim() : null;

    const cuaca =
        typeof req.body?.cuaca === 'string' && req.body.cuaca.trim() !== ''
            ? req.body.cuaca.trim()
            : null;

    const dokumentasi =
        typeof req.body?.dokumentasi === 'string' && req.body.dokumentasi.trim() !== ''
            ? req.body.dokumentasi
            : null;

    const status =
        String(req.body?.status || 'submitted').toLowerCase() === 'draft' ? 'draft' : 'submitted';

    if (!proyekId || !uraianPekerjaan) {
        return res.status(400).json({
            message: 'Proyek dan uraian pekerjaan wajib diisi.',
        });
    }

    try {
        const [proyekRows] = await db.query('SELECT id FROM proyek WHERE id = ?', [proyekId]);
        if (proyekRows.length === 0) {
            return res.status(404).json({ message: 'Proyek tidak ditemukan.' });
        }

        const namaBangunan = await resolveNamaBangunan(
            proyekId,
            bangunanId,
            req.body?.nama_bangunan
        );

        let result;
        try {
            [result] = await db.query(
                `INSERT INTO progress_harian (
                    proyek_id,
                    bangunan_id,
                    nama_bangunan,
                    pelaksana,
                    uraian_pekerjaan,
                    tanggal_laporan,
                    bobot_realisasi,
                    catatan,
                    cuaca,
                    dokumentasi,
                    status,
                    revision_count,
                    created_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
                [
                    proyekId,
                    bangunanId,
                    namaBangunan,
                    pelaksana,
                    uraianPekerjaan,
                    tanggalLaporan,
                    bobotRealisasi,
                    catatan,
                    cuaca,
                    dokumentasi,
                    status,
                    req.user?.id || null,
                ]
            );
        } catch (colErr) {
            if (colErr.code === 'ER_BAD_FIELD_ERROR') {
                [result] = await db.query(
                    `INSERT INTO progress_harian (
                        proyek_id,
                        bangunan_id,
                        nama_bangunan,
                        pelaksana,
                        uraian_pekerjaan,
                        tanggal_laporan,
                        bobot_realisasi,
                        catatan,
                        cuaca,
                        dokumentasi,
                        created_by
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        proyekId,
                        bangunanId,
                        namaBangunan,
                        pelaksana,
                        uraianPekerjaan,
                        tanggalLaporan,
                        bobotRealisasi,
                        catatan,
                        cuaca,
                        dokumentasi,
                        req.user?.id || null,
                    ]
                );
            } else {
                throw colErr;
            }
        }

        await recordProgressRevision(db, {
            progressId: result.insertId,
            statusSnapshot: status,
            bobotRealisasi,
            uraianPekerjaan,
            catatan,
            cuaca,
            revisionNote: status === 'draft' ? 'Disimpan sebagai draft' : 'Submit laporan awal',
            revisedBy: req.user?.id || null,
        });

        if (status === 'submitted') {
            await syncBuildingAndProjectProgress(proyekId, bangunanId);
        }

        res.status(201).json({
            id: result.insertId,
            proyek_id: proyekId,
            bangunan_id: bangunanId,
            nama_bangunan: namaBangunan,
            pelaksana,
            uraian_pekerjaan: uraianPekerjaan,
            tanggal_laporan: tanggalLaporan,
            bobot_realisasi: bobotRealisasi,
            catatan,
            kendala: catatan,
            cuaca,
            dokumentasi,
            status,
            message:
                status === 'draft'
                    ? 'Laporan progress disimpan sebagai draft.'
                    : 'Laporan progress harian berhasil disubmit.',
        });
    } catch (error) {
        res.status(500).json({
            message: 'Gagal menyimpan laporan progress harian',
            error: error.message,
        });
    }
};

function normalizeDateOnly(value, fallback = null) {
    if (!value) return fallback;
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return value.toISOString().slice(0, 10);
    }
    const str = String(value).trim();
    if (!str) return fallback;
    return str.slice(0, 10);
}

// PUT /progress/:id
const updateProgress = async (req, res) => {
    const { id } = req.params;

    try {
        const [existingRows] = await db.query(
            'SELECT * FROM progress_harian WHERE id = ?',
            [id]
        );
        if (existingRows.length === 0) {
            return res.status(404).json({ message: 'Laporan progress tidak ditemukan.' });
        }

        const existing = existingRows[0];
        const proyekId = req.body?.proyek_id ? Number(req.body.proyek_id) : existing.proyek_id;
        if (Number(proyekId) !== Number(existing.proyek_id)) {
            return res.status(403).json({
                message: 'Tidak diperbolehkan memindahkan laporan ke proyek lain.',
            });
        }
        const bangunanId =
            req.body?.bangunan_id !== undefined
                ? req.body.bangunan_id === null || String(req.body.bangunan_id).trim() === ''
                    ? null
                    : Number(req.body.bangunan_id)
                : existing.bangunan_id;

        const namaBangunan =
            req.body?.nama_bangunan !== undefined || req.body?.bangunan_id !== undefined
                ? await resolveNamaBangunan(proyekId, bangunanId, req.body?.nama_bangunan)
                : existing.nama_bangunan;

        const pelaksana =
            req.body?.pelaksana !== undefined
                ? typeof req.body.pelaksana === 'string' && req.body.pelaksana.trim() !== ''
                    ? req.body.pelaksana.trim()
                    : null
                : existing.pelaksana;

        const uraianPekerjaan =
            req.body?.uraian_pekerjaan !== undefined
                ? String(req.body.uraian_pekerjaan).trim()
                : existing.uraian_pekerjaan;

        const tanggalLaporan =
            req.body?.tanggal_laporan !== undefined && String(req.body.tanggal_laporan).trim() !== ''
                ? normalizeDateOnly(req.body.tanggal_laporan, normalizeDateOnly(existing.tanggal_laporan))
                : normalizeDateOnly(existing.tanggal_laporan, new Date().toISOString().split('T')[0]);

        const bobotRaw =
            req.body?.bobot_realisasi !== undefined
                ? Number(req.body.bobot_realisasi)
                : Number(existing.bobot_realisasi);
        if (req.body?.bobot_realisasi !== undefined && (!Number.isFinite(bobotRaw) || bobotRaw < 0 || bobotRaw > 100)) {
            return res.status(400).json({ message: 'Bobot realisasi harus berada antara 0 sampai 100%.' });
        }
        const bobotRealisasi = Math.min(Math.max(Number(bobotRaw) || 0, 0), 100);

        const rawCatatan =
            req.body?.catatan !== undefined ? req.body.catatan : req.body?.kendala;
        const catatan =
            rawCatatan !== undefined
                ? typeof rawCatatan === 'string' && rawCatatan.trim() !== ''
                    ? rawCatatan.trim()
                    : null
                : existing.catatan;

        const cuaca =
            req.body?.cuaca !== undefined
                ? typeof req.body.cuaca === 'string' && req.body.cuaca.trim() !== ''
                    ? req.body.cuaca.trim()
                    : null
                : existing.cuaca;

        const dokumentasi =
            req.body?.dokumentasi !== undefined
                ? typeof req.body.dokumentasi === 'string' && req.body.dokumentasi.trim() !== ''
                    ? req.body.dokumentasi
                    : null
                : existing.dokumentasi;

        const nextStatus =
            req.body?.status !== undefined
                ? String(req.body.status).toLowerCase() === 'draft'
                    ? 'draft'
                    : 'submitted'
                : existing.status || 'submitted';

        const revisionNote =
            typeof req.body?.revision_note === 'string' && req.body.revision_note.trim() !== ''
                ? req.body.revision_note.trim()
                : nextStatus === 'submitted' && existing.status === 'draft'
                  ? 'Submit laporan dari draft'
                  : 'Revisi laporan progress';

        if (!uraianPekerjaan) {
            return res.status(400).json({ message: 'Uraian pekerjaan wajib diisi.' });
        }

        const nextRevCount = Number(existing.revision_count || 0) + 1;

        try {
            await db.query(
                `UPDATE progress_harian
                 SET proyek_id = ?,
                     bangunan_id = ?,
                     nama_bangunan = ?,
                     pelaksana = ?,
                     uraian_pekerjaan = ?,
                     tanggal_laporan = ?,
                     bobot_realisasi = ?,
                     catatan = ?,
                     cuaca = ?,
                     dokumentasi = ?,
                     status = ?,
                     revision_count = ?
                 WHERE id = ?`,
                [
                    proyekId,
                    bangunanId,
                    namaBangunan,
                    pelaksana,
                    uraianPekerjaan,
                    tanggalLaporan,
                    bobotRealisasi,
                    catatan,
                    cuaca,
                    dokumentasi,
                    nextStatus,
                    nextRevCount,
                    id,
                ]
            );
        } catch (colErr) {
            if (colErr.code === 'ER_BAD_FIELD_ERROR') {
                await db.query(
                    `UPDATE progress_harian
                     SET proyek_id = ?,
                         bangunan_id = ?,
                         nama_bangunan = ?,
                         pelaksana = ?,
                         uraian_pekerjaan = ?,
                         tanggal_laporan = ?,
                         bobot_realisasi = ?,
                         catatan = ?,
                         cuaca = ?,
                         dokumentasi = ?
                     WHERE id = ?`,
                    [
                        proyekId,
                        bangunanId,
                        namaBangunan,
                        pelaksana,
                        uraianPekerjaan,
                        tanggalLaporan,
                        bobotRealisasi,
                        catatan,
                        cuaca,
                        dokumentasi,
                        id,
                    ]
                );
            } else {
                throw colErr;
            }
        }

        await recordProgressRevision(db, {
            progressId: Number(id),
            statusSnapshot: nextStatus,
            bobotRealisasi,
            uraianPekerjaan,
            catatan,
            cuaca,
            revisionNote,
            revisedBy: req.user?.id || null,
        });

        await syncBuildingAndProjectProgress(existing.proyek_id, existing.bangunan_id);
        await syncBuildingAndProjectProgress(proyekId, bangunanId);

        res.json({
            message:
                nextStatus === 'draft'
                    ? 'Draft laporan progress diperbarui.'
                    : 'Laporan progress harian berhasil diperbarui.',
            status: nextStatus,
            revision_count: nextRevCount,
        });
    } catch (error) {
        res.status(500).json({
            message: 'Gagal memperbarui laporan progress harian',
            error: error.message,
        });
    }
};

// DELETE /progress/:id
const deleteProgress = async (req, res) => {
    const { id } = req.params;

    try {
        const [existingRows] = await db.query(
            'SELECT proyek_id, bangunan_id FROM progress_harian WHERE id = ?',
            [id]
        );
        if (existingRows.length === 0) {
            return res.status(404).json({ message: 'Laporan progress tidak ditemukan.' });
        }

        const { proyek_id: proyekId, bangunan_id: bangunanId } = existingRows[0];

        let linkedImages = [];
        try {
            const [imgRows] = await db.query(
                'SELECT id, file_path, thumb_path FROM progress_images WHERE progress_id = ?',
                [id]
            );
            linkedImages = imgRows;
        } catch (imgErr) {
            if (imgErr?.code !== 'ER_NO_SUCH_TABLE') throw imgErr;
        }

        await db.query('DELETE FROM progress_harian WHERE id = ?', [id]);
        await Promise.allSettled(
            linkedImages.map((img) =>
                deleteStoredImageFiles({ filePath: img.file_path, thumbPath: img.thumb_path })
            )
        );
        await syncBuildingAndProjectProgress(proyekId, bangunanId);

        res.json({ message: 'Laporan progress harian berhasil dihapus.' });
    } catch (error) {
        res.status(500).json({
            message: 'Gagal menghapus laporan progress harian',
            error: error.message,
        });
    }
};

// POST /progress/:id/images
const uploadProgressImages = async (req, res) => {
    const progressId = Number(req.params.id);
    if (!Number.isInteger(progressId) || progressId <= 0) {
        return res.status(400).json({ message: 'ID laporan progress tidak valid.' });
    }

    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
        return res.status(400).json({ message: 'Pilih minimal satu gambar untuk diunggah.' });
    }

    try {
        const [progRows] = await db.query(
            'SELECT id, proyek_id FROM progress_harian WHERE id = ? LIMIT 1',
            [progressId]
        );
        if (progRows.length === 0) {
            return res.status(404).json({ message: 'Laporan progress tidak ditemukan.' });
        }

        const proyekId = Number(progRows[0].proyek_id);

        const [[countRow]] = await db.query(
            'SELECT COUNT(*) AS cnt FROM progress_images WHERE progress_id = ?',
            [progressId]
        );
        const existingCount = Number(countRow?.cnt || 0);
        if (existingCount + files.length > MAX_FILES_PER_REQUEST) {
            return res.status(400).json({
                message: `Maksimal ${MAX_FILES_PER_REQUEST} foto per laporan. Saat ini sudah ada ${existingCount} foto tersimpan.`,
            });
        }

        const uploaded = [];
        const failed = [];

        for (const file of files) {
            try {
                const processed = await processAndSaveReportImage(file, { projectId: proyekId });
                try {
                    const [insertRes] = await db.query(
                        `INSERT INTO progress_images (
                            progress_id, proyek_id, original_name, mime_type,
                            original_size, file_size, thumb_size, width, height,
                            file_path, thumb_path, created_by
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            progressId,
                            proyekId,
                            processed.originalName,
                            processed.mimeType,
                            processed.originalSize,
                            processed.fileSize,
                            processed.thumbSize,
                            processed.width,
                            processed.height,
                            processed.filePath,
                            processed.thumbPath,
                            req.user?.id || null,
                        ]
                    );

                    uploaded.push(
                        mapProgressImageRow({
                            id: insertRes.insertId,
                            progress_id: progressId,
                            proyek_id: proyekId,
                            original_name: processed.originalName,
                            mime_type: processed.mimeType,
                            original_size: processed.originalSize,
                            file_size: processed.fileSize,
                            thumb_size: processed.thumbSize,
                            width: processed.width,
                            height: processed.height,
                            created_at: new Date(),
                        })
                    );
                } catch (dbErr) {
                    await deleteStoredImageFiles({
                        filePath: processed.filePath,
                        thumbPath: processed.thumbPath,
                    });
                    throw dbErr;
                }
            } catch (fileErr) {
                failed.push({
                    original_name: file?.originalname || 'unknown',
                    error: fileErr?.message || 'Gagal memproses gambar.',
                });
            }
        }

        if (uploaded.length === 0) {
            return res.status(400).json({
                message: failed[0]?.error || 'Semua gambar gagal diproses.',
                uploaded: [],
                failed,
            });
        }

        await syncProgressDokumentasiMarker(progressId);

        const [allRows] = await db.query(
            `SELECT id, progress_id, proyek_id, original_name, mime_type,
                    original_size, file_size, thumb_size, width, height, created_at
             FROM progress_images
             WHERE progress_id = ?
             ORDER BY id ASC`,
            [progressId]
        );
        const images = allRows.map(mapProgressImageRow);

        const statusCode = failed.length > 0 ? 207 : 201;
        return res.status(statusCode).json({
            message:
                failed.length > 0
                    ? `${uploaded.length} gambar berhasil dikonversi ke WebP, ${failed.length} gagal.`
                    : `${uploaded.length} gambar berhasil dikonversi ke WebP dan disimpan.`,
            uploaded,
            failed,
            images,
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal mengunggah gambar dokumentasi laporan.',
            error: error.message,
        });
    }
};

// GET /progress/images/:imageId/file?variant=thumb|full
const getProgressImageFile = async (req, res) => {
    const imageId = Number(req.params.imageId);
    if (!Number.isInteger(imageId) || imageId <= 0) {
        return res.status(400).json({ message: 'ID gambar tidak valid.' });
    }

    const variant =
        String(req.query?.variant || 'full').toLowerCase().trim() === 'thumb'
            ? 'thumb'
            : 'full';

    try {
        const [rows] = await db.query(
            `SELECT id, progress_id, proyek_id, mime_type, file_path, thumb_path
             FROM progress_images
             WHERE id = ?
             LIMIT 1`,
            [imageId]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: 'File gambar tidak ditemukan.' });
        }

        const image = rows[0];
        const relPath = variant === 'thumb' ? image.thumb_path : image.file_path;
        const absPath = resolveSafeUploadPath(relPath);
        if (!absPath) {
            return res.status(400).json({ message: 'Path file gambar tidak valid.' });
        }

        try {
            const stat = await fs.stat(absPath);
            if (!stat.isFile()) {
                return res.status(404).json({ message: 'Berkas gambar tidak ditemukan di penyimpanan.' });
            }
        } catch (_) {
            return res.status(404).json({ message: 'Berkas gambar tidak ditemukan di penyimpanan.' });
        }

        res.setHeader('Content-Type', image.mime_type || 'image/webp');
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader(
            'Content-Disposition',
            `inline; filename="progress-${image.progress_id}-${image.id}-${variant}.webp"`
        );

        return res.sendFile(absPath);
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal mengambil gambar dokumentasi.',
            error: error.message,
        });
    }
};

// DELETE /progress/images/:imageId
const deleteProgressImage = async (req, res) => {
    const imageId = Number(req.params.imageId);
    if (!Number.isInteger(imageId) || imageId <= 0) {
        return res.status(400).json({ message: 'ID gambar tidak valid.' });
    }

    try {
        const [rows] = await db.query(
            'SELECT id, progress_id, file_path, thumb_path FROM progress_images WHERE id = ? LIMIT 1',
            [imageId]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Gambar dokumentasi tidak ditemukan.' });
        }

        const image = rows[0];
        await db.query('DELETE FROM progress_images WHERE id = ?', [imageId]);
        await deleteStoredImageFiles({
            filePath: image.file_path,
            thumbPath: image.thumb_path,
        });
        await syncProgressDokumentasiMarker(image.progress_id);

        return res.json({
            message: 'Gambar dokumentasi berhasil dihapus.',
            id: image.id,
            progress_id: image.progress_id,
        });
    } catch (error) {
        return res.status(500).json({
            message: 'Gagal menghapus gambar dokumentasi.',
            error: error.message,
        });
    }
};

module.exports = {
    getAllProgress,
    getProgressRevisions,
    createProgress,
    updateProgress,
    deleteProgress,
    uploadProgressImages,
    getProgressImageFile,
    deleteProgressImage,
    attachProgressImages,
};