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
router.get('/materials/search', authenticateToken, logistikController.listMaterialMaster);
router.post(
    '/materials',
    authenticateToken,
    requireProjectAccess({ allowedRoles: LOGISTIK_WRITE_ROLES, permissionKey: 'mos.manage', optionalProject: true }),
    logistikController.createMaterialQuick
);
router.post(
    '/materials/quick-add',
    authenticateToken,
    requireProjectAccess({ allowedRoles: LOGISTIK_WRITE_ROLES, permissionKey: 'mos.manage', optionalProject: true }),
    logistikController.createMaterialQuick
);
router.put(
    '/materials/:id',
    authenticateToken,
    requireProjectAccess({ allowedRoles: LOGISTIK_WRITE_ROLES, permissionKey: 'mos.manage', optionalProject: true }),
    logistikController.updateMaterialMaster
);
router.delete(
    '/materials/:id',
    authenticateToken,
    requireProjectAccess({ allowedRoles: LOGISTIK_WRITE_ROLES, permissionKey: 'mos.manage', optionalProject: true }),
    logistikController.deleteMaterialMaster
);
router.patch(
    '/materials/:id/restore',
    authenticateToken,
    requireProjectAccess({ allowedRoles: LOGISTIK_WRITE_ROLES, permissionKey: 'mos.manage', optionalProject: true }),
    logistikController.restoreMaterialMaster
);

router.get(
    '/mos/material-suggestions',
    authenticateToken,
    requireProjectAccess({ permissionKey: 'mos.view' }),
    logistikController.getMosMaterialSuggestions
);

router.get(
    '/mos/recap',
    authenticateToken,
    requireProjectAccess({ permissionKey: 'mos.view', optionalProject: true }),
    logistikController.getMosRecap
);

router.get(
    '/mos/transactions',
    authenticateToken,
    requireProjectAccess({ permissionKey: 'mos.view', optionalProject: true }),
    logistikController.getMosTransactions
);

router.post(
    '/mos/incoming-batch',
    authenticateToken,
    requireProjectAccess({ allowedRoles: LOGISTIK_WRITE_ROLES, permissionKey: 'mos.manage' }),
    logistikController.createIncomingBatch
);

router.put(
    '/mos/:id',
    authenticateToken,
    requireProjectAccess({
        allowedRoles: LOGISTIK_WRITE_ROLES,
        permissionKey: 'mos.manage',
        entityTable: 'mos',
    }),
    logistikController.updateMosTransaction
);

router.delete(
    '/mos/:id',
    authenticateToken,
    requireProjectAccess({
        allowedRoles: LOGISTIK_WRITE_ROLES,
        permissionKey: 'mos.manage',
        entityTable: 'mos',
    }),
    logistikController.deleteMosTransaction
);

module.exports = router;
