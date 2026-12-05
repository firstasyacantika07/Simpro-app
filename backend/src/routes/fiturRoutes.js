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

router.get(
  '/mos',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'mos.view', optionalProject: true }),
  fiturController.listMos
);
router.post(
  '/mos',
  authenticateToken,
  requireProjectAccess({ allowedRoles: MOS_WRITE_ROLES, permissionKey: 'mos.manage' }),
  fiturController.createMos
);

module.exports = router;
