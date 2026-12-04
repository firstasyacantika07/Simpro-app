const express = require('express');
const router = express.Router();
const fiturController = require('../controllers/fiturController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { requireProjectAccess } = require('../middleware/projectAccessMiddleware');

const MOS_WRITE_ROLES = [
  'Logistik',
  'Admin Proyek',
  'PM',
  'Project Manager',
  'Proyek Manager',
];

const PROGRESS_WRITE_ROLES = [
  'QS (Quantity Surveyor)',
  'QS',
  'PM',
  'Project Manager',
  'Proyek Manager',
];

router.get(
  '/mos',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'mos.view', optionalProject: true }),
  fiturController.listMos
);
router.get(
  '/progress',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'progress.view', optionalProject: true }),
  fiturController.listProgress
);
router.post(
  '/mos',
  authenticateToken,
  requireProjectAccess({ allowedRoles: MOS_WRITE_ROLES, permissionKey: 'mos.manage' }),
  fiturController.createMos
);
router.post(
  '/progress',
  authenticateToken,
  requireProjectAccess({ allowedRoles: PROGRESS_WRITE_ROLES, permissionKey: 'progress.create' }),
  fiturController.createProgress
);

module.exports = router;
