const db = require('../config/db');
const { isSuperAdminRole } = require('../middleware/authMiddleware');

async function listMos(req, res) {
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

    let rows = [];
    try {
      const [resRows] = await db.query(
        `SELECT id,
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
                keterangan,
                created_at,
                updated_at
         FROM mos
         ${whereSql}
         ORDER BY COALESCE(tanggal_update, tanggal_masuk, created_at) DESC, id DESC`,
        params
      );
      rows = resRows;
    } catch (colErr) {
      if (colErr.code === 'ER_BAD_FIELD_ERROR') {
        const [fallbackRows] = await db.query(
          `SELECT id,
                  proyek_id,
                  kode_material,
                  nama_material,
                  tanggal_masuk,
                  tanggal_update,
                  jumlah,
                  jumlah_masuk,
                  jumlah_terpakai,
                  satuan,
                  created_at,
                  updated_at
           FROM mos
           ${whereSql}
           ORDER BY COALESCE(tanggal_update, tanggal_masuk, created_at) DESC, id DESC`,
          params
        );
        rows = fallbackRows;
      } else {
        throw colErr;
      }
    }

    return res.json(rows);
  } catch (error) {
    return res.status(500).json({
      message: 'Gagal mengambil data MOS',
      error: error.message,
    });
  }
}

async function createMos(req, res) {
  try {
    const {
      proyek_id,
      kode_material,
      nama_material,
      satuan,
      jumlah_masuk,
      jumlah_terpakai,
      tanggal_masuk,
      tanggal_update,
    } = req.body;

    if (!proyek_id || !nama_material) {
      return res.status(400).json({
        message: 'Proyek dan nama material wajib diisi.',
      });
    }

    const masukVal = Number(jumlah_masuk) || 0;
    const terpakaiVal = Number(jumlah_terpakai) || 0;
    const sisaVal = Math.max(masukVal - terpakaiVal, 0);
    const tglUpdate =
      tanggal_update || tanggal_masuk || new Date().toISOString().split('T')[0];

    const [result] = await db.query(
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
        Number(proyek_id),
        kode_material ? String(kode_material).trim() : null,
        String(nama_material).trim(),
        tanggal_masuk || tglUpdate,
        tglUpdate,
        sisaVal,
        masukVal,
        terpakaiVal,
        String(satuan || 'Unit').trim(),
      ]
    );

    return res.status(201).json({
      id: result.insertId,
      message: 'Data MOS berhasil ditambahkan',
    });
  } catch (error) {
    return res.status(500).json({
      message: 'Gagal menambahkan data MOS',
      error: error.message,
    });
  }
}

module.exports = {
  listMos,
  createMos,
};