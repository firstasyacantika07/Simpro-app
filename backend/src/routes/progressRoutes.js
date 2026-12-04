const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/authMiddleware');
const { requireProjectAccess } = require('../middleware/projectAccessMiddleware');
const progressController = require('../controllers/progressController');

const PROGRESS_WRITE_ROLES = [
    'QS (Quantity Surveyor)',
    'QS',
    'PM',
    'Project Manager',
    'Proyek Manager',
];

// GET /progress (opsional ?proyek_id=... atau ?bangunan_id=...)
router.get(
    '/progress',
    authenticateToken,
    requireProjectAccess({ permissionKey: 'progress.view', optionalProject: true }),
    progressController.getAllProgress
);

// POST /progress
router.post(
    '/progress',
    authenticateToken,
    requireProjectAccess({ allowedRoles: PROGRESS_WRITE_ROLES, permissionKey: 'progress.create' }),
    progressController.createProgress
);

// PUT /progress/:id
router.put(
    '/progress/:id',
    authenticateToken,
    requireProjectAccess({
        allowedRoles: PROGRESS_WRITE_ROLES,
        permissionKey: 'progress.create',
        entityTable: 'progress_harian',
    }),
    progressController.updateProgress
);

// DELETE /progress/:id
router.delete(
    '/progress/:id',
    authenticateToken,
    requireProjectAccess({
        allowedRoles: PROGRESS_WRITE_ROLES,
        permissionKey: 'progress.create',
        entityTable: 'progress_harian',
    }),
    progressController.deleteProgress
);

router.get(
    '/progress/:id/revisions',
    authenticateToken,
    requireProjectAccess({ permissionKey: 'progress.view', entityTable: 'progress_harian' }),
    progressController.getProgressRevisions
);

module.exports = router;
