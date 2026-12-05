const db = require('../config/db');
const { isSuperAdminRole } = require('../middleware/authMiddleware');

// GET /mos
const getAllMos = async (req, res) => {
    const { proyek_id } = req.query;
    try {
        const params = [];
        let whereSql = '';
        if (proyek_id) {
            whereSql = 'WHERE proyek_id = ?';
            params.push(proyek_id);
        } else if (!isSuperAdminRole(req.user?.role)) {
            whereSql = `WHERE proyek_id IN (
                SELECT project_id FROM project_members WHERE user_id = ? AND status = 'active'
            )`;
            params.push(req.user.id);
        }

        const [rows] = await db.query(
            `SELECT * FROM mos ${whereSql} ORDER BY tanggal_update DESC, id DESC`,
            params
        );
        res.json(rows);
    } catch (error) {
        res.status(500).json({ message: 'Gagal memuat data MOS', error: error.message });
    }
};

// POST /mos
const createMos = async (req, res) => {
    const {
        proyek_id,
        kode_material,
        nama_material,
        satuan,
        jumlah_masuk,
        jumlah_terpakai,
        tanggal_update,
    } = req.body;

    if (!proyek_id || !kode_material || !nama_material) {
        return res.status(400).json({
            message: 'Proyek, kode material, dan nama material wajib diisi.',
        });
    }

    try {
        const [result] = await db.query(
            `INSERT INTO mos (proyek_id, kode_material, nama_material, satuan, jumlah_masuk, jumlah_terpakai, tanggal_update)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                Number(proyek_id),
                String(kode_material).trim(),
                String(nama_material).trim(),
                String(satuan || 'Unit').trim(),
                Number(jumlah_masuk) || 0,
                Number(jumlah_terpakai) || 0,
                tanggal_update || new Date().toISOString().split('T')[0],
            ]
        );
        res.status(201).json({ id: result.insertId, message: 'Data MOS berhasil disimpan.' });
    } catch (error) {
        res.status(500).json({ message: 'Gagal menyimpan data MOS', error: error.message });
    }
};

module.exports = {
    getAllMos,
    createMos,
};