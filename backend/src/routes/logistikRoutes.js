const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/authMiddleware');
const { requireProjectAccess } = require('../middleware/projectAccessMiddleware');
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
    requireProjectAccess({ allowedRoles: LOGISTIK_WRITE_ROLES, permissionKey: 'mos.manage', optionalProject: true }),
    logistikController.createSupplierQuick
);

router.get('/materials', authenticateToken, logistikController.listMaterialMaster);
router.post(
    '/materials/quick-add',
    authenticateToken,
    requireProjectAccess({ allowedRoles: LOGISTIK_WRITE_ROLES, permissionKey: 'mos.manage', optionalProject: true }),
    logistikController.createMaterialQuick
);

router.post(
    '/mos/incoming-batch',
    authenticateToken,
    requireProjectAccess({ allowedRoles: LOGISTIK_WRITE_ROLES, permissionKey: 'mos.manage' }),
    logistikController.createIncomingBatch
);

module.exports = router;
