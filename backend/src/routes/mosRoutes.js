const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/authMiddleware');
const { requireProjectAccess } = require('../middleware/projectAccessMiddleware');
const {
    getAllMos,
    createMos,
    updateMos,
    deleteMos,
} = require('../controllers/mosController');

const MOS_WRITE_ROLES = [
    'Logistik',
    'Admin Proyek',
    'PM',
    'Project Manager',
    'Proyek Manager',
];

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
    updateMos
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
    deleteMos
);

module.exports = router;
