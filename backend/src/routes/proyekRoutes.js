const express = require('express');
const router = express.Router();
const proyekController = require('../controllers/proyekController');
const progressRecapController = require('../controllers/progressRecapController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { requireProjectAccess } = require('../middleware/projectAccessMiddleware');

router.get('/', authenticateToken, proyekController.getAllProjects);
router.get('/roles/active', authenticateToken, proyekController.getActiveRolesForWorkspace);
router.get('/invitations/mine', authenticateToken, proyekController.getMyInvitationRequests);

router.get('/:id/bangunan', authenticateToken, requireProjectAccess(), proyekController.getBangunanByProject);
router.post(
  '/:id/bangunan',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'building.manage', allowedRoles: ['Project Manager', 'PM'] }),
  proyekController.createBangunan
);
router.delete(
  '/:id/bangunan/:bangunanId',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'building.manage', allowedRoles: ['Project Manager', 'PM'] }),
  proyekController.deleteBangunan
);

router.get(
  '/:id/progress-harian',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'progress.view' }),
  proyekController.getProgressHarianByProject
);
router.get(
  '/:id/progress-recap',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'progress.view' }),
  progressRecapController.getBuildingProgressRecap
);
router.get(
  '/:id/progress-recap/pdf',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'progress.view' }),
  progressRecapController.exportBuildingProgressRecapPdf
);
router.get('/:id/anggota', authenticateToken, requireProjectAccess(), proyekController.getProjectMembers);

router.get(
  '/:id/check-email',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'member.invite', allowedRoles: ['Project Manager', 'PM'] }),
  proyekController.checkInviteEmail
);
router.get(
  '/:id/invitations',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'member.invite', allowedRoles: ['Project Manager', 'PM'] }),
  proyekController.getProjectInvitations
);
router.post(
  '/:id/invite',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'member.invite', allowedRoles: ['Project Manager', 'PM'] }),
  proyekController.requestProjectInvitation
);
router.post(
  '/:id/invitation-requests',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'member.invite', allowedRoles: ['Project Manager', 'PM'] }),
  proyekController.requestProjectInvitation
);
router.post(
  '/:id/invitations/:invitationId/cancel',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'member.invite', allowedRoles: ['Project Manager', 'PM'] }),
  proyekController.cancelProjectInvitation
);
router.post(
  '/:id/invitations/:invitationId/resend',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'member.invite', allowedRoles: ['Project Manager', 'PM'] }),
  proyekController.resendProjectInvitation
);

router.post('/', authenticateToken, proyekController.createProject);
router.put(
  '/:id',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'project.manage', allowedRoles: ['Project Manager', 'PM'] }),
  proyekController.updateProject
);
router.delete(
  '/:id',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'project.manage', allowedRoles: ['Project Manager', 'PM'] }),
  proyekController.deleteProject
);
router.patch(
  '/:id/restore',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'project.manage', allowedRoles: ['Project Manager', 'PM'] }),
  proyekController.restoreProject
);

router.get(
  '/:id/workspace',
  authenticateToken,
  requireProjectAccess(),
  proyekController.getProjectWorkspaceContext
);

router.delete(
  '/:id/anggota/:memberId',
  authenticateToken,
  requireProjectAccess({ permissionKey: 'member.invite', allowedRoles: ['Project Manager', 'PM'] }),
  proyekController.removeProjectMember
);

module.exports = router;
