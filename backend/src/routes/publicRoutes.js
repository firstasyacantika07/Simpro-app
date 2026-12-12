const express = require('express');
const db = require('../config/db');

const router = express.Router();

/**
 * GET /api/public/site-contents
 * Mengembalikan konten publik non-sensitif dari tabel site_contents
 * yang dikelola oleh Super Admin melalui menu Kelola Konten Web.
 */
router.get('/site-contents', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT content_key, section_label, title, subtitle, body, cta_text, updated_at
       FROM site_contents
       ORDER BY id ASC`
    );

    const byKey = {};
    for (const row of rows) {
      byKey[row.content_key] = row;
    }

    return res.json({ data: rows, byKey });
  } catch (err) {
    console.error('Public get site_contents error:', err);
    return res.status(500).json({ message: 'Gagal memuat konten publik website.' });
  }
});

module.exports = router;
