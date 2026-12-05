const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/authMiddleware');
const { requireProjectAccess } = require('../middleware/projectAccessMiddleware');
const {
    getAllMos,
    createMos,
} = require('../controllers/mosController');
const {
    getMosRecap,
    updateMosTransaction,
    deleteMosTransaction,
} = require('../controllers/logistikController');

const MOS_WRITE_ROLES = [
    'Logistik',
    'Admin Proyek',
    'PM',
    'Project Manager',
    'Proyek Manager',
];

// GET /mos/recap
router.get(
    '/mos/recap',
    authenticateToken,
    requireProjectAccess({ permissionKey: 'mos.view', optionalProject: true }),
    getMosRecap
);

// GET /mos
router.get(
    '/mos',
    authenticateToken,
    requireProjectAccess({ permissionKey: 'mos.view', optionalProject: true }),
    getAllMos
);

// POST /mos
router.post(
    '/mos',
    authenticateToken,
    requireProjectAccess({ allowedRoles: MOS_WRITE_ROLES, permissionKey: 'mos.manage' }),
    createMos
);

// PUT /mos/:id
router.put(
    '/mos/:id',
    authenticateToken,
    requireProjectAccess({
        allowedRoles: MOS_WRITE_ROLES,
        permissionKey: 'mos.manage',
        entityTable: 'mos',
    }),
    updateMosTransaction
);

// DELETE /mos/:id
router.delete(
    '/mos/:id',
    authenticateToken,
    requireProjectAccess({
        allowedRoles: MOS_WRITE_ROLES,
        permissionKey: 'mos.manage',
        entityTable: 'mos',
    }),
    deleteMosTransaction
);

module.exports = router;
