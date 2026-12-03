const db = require('../config/db');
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

async function listMaterialMaster(req, res) {
    try {
        const [rows] = await db.query(
            'SELECT id, kode_material, nama_material, satuan, kategori, created_at FROM material_master ORDER BY nama_material ASC'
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

async function createMaterialQuick(req, res) {
    const kodeMaterial = String(req.body?.kode_material || '').trim();
    const namaMaterial = String(req.body?.nama_material || '').trim();
    const satuan = String(req.body?.satuan || 'Unit').trim() || 'Unit';
    const kategori =
        req.body?.kategori !== undefined && String(req.body.kategori).trim() !== ''
            ? String(req.body.kategori).trim()
            : null;

    if (!namaMaterial) {
        return res.status(400).json({ message: 'Nama material wajib diisi.' });
    }

    const finalCode =
        kodeMaterial || `MAT-${Date.now().toString().slice(-5)}`;

    try {
        const [result] = await db.query(
            `INSERT INTO material_master (kode_material, nama_material, satuan, kategori)
       VALUES (?, ?, ?, ?)`,
            [finalCode, namaMaterial, satuan, kategori]
        );

        return res.status(201).json({
            id: result.insertId,
            data: {
                id: result.insertId,
                kode_material: finalCode,
                nama_material: namaMaterial,
                satuan,
                kategori,
            },
            message: `Material "${namaMaterial}" berhasil ditambahkan ke master.`,
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Kode material sudah digunakan.' });
        }
        return res.status(500).json({
            message: 'Gagal menambah material master.',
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

        for (const item of validItems) {
            const kodeMat =
                typeof item.kode_material === 'string' && item.kode_material.trim() !== ''
                    ? item.kode_material.trim()
                    : null;
            const namaMat = String(item.nama_material).trim();
            const satuan =
                typeof item.satuan === 'string' && item.satuan.trim() !== ''
                    ? item.satuan.trim()
                    : 'Unit';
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

module.exports = {
    listSuppliers,
    createSupplierQuick,
    listMaterialMaster,
    createMaterialQuick,
    createIncomingBatch,
};