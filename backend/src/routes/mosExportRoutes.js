const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/authMiddleware');
const { requireProjectAccess } = require('../middleware/projectAccessMiddleware');
const { exportMosExcel, exportMosPdf } = require('../controllers/mosExportController');

// GET /api/fitur/mos/export/excel
router.get(
  '/mos/export/excel',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'mos.export', optionalProject: true }),
  exportMosExcel
);

// GET /api/fitur/mos/export/pdf
router.get(
  '/mos/export/pdf',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'mos.export', optionalProject: true }),
  exportMosPdf
);

module.exports = router;
