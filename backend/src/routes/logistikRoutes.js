const express = require('express');
const router = express.Router();
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');
const logistikController = require('../controllers/logistikController');

const LOGISTIK_WRITE_ROLES = [
    'Logistik',
    'Admin Proyek',
    'PM',
    'Project Manager',
    'Proyek Manager',
];

router.get('/suppliers', authenticateToken, logistikController.listSuppliers);
router.post(
    '/suppliers/quick-add',
    authenticateToken,
    authorizeRoles(...LOGISTIK_WRITE_ROLES),
    logistikController.createSupplierQuick
);

router.get('/materials', authenticateToken, logistikController.listMaterialMaster);
router.post(
    '/materials/quick-add',
    authenticateToken,
    authorizeRoles(...LOGISTIK_WRITE_ROLES),
    logistikController.createMaterialQuick
);

router.post(
    '/mos/incoming-batch',
    authenticateToken,
    authorizeRoles(...LOGISTIK_WRITE_ROLES),
    logistikController.createIncomingBatch
);

module.exports = router;