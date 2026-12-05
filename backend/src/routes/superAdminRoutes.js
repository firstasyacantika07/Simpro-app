const express = require('express');
const superAdminController = require('../controllers/superAdminController');
const { authenticateToken, requireSuperAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken, requireSuperAdmin);

router.get('/overview', superAdminController.getSystemOverview);
router.get('/users', superAdminController.getAllUsers);
router.post('/users', superAdminController.createUser);
router.put('/users/:id', superAdminController.updateUser);
router.patch('/users/:id/role', superAdminController.updateUserRole);
router.get('/users/:id/relations', superAdminController.getUserRelations);
router.delete('/users/:id', superAdminController.deleteUser);
router.get('/projects', superAdminController.getAllProjects);
router.get('/invitations', superAdminController.getInvitations);
router.post('/invitations/:id/review', superAdminController.reviewInvitationRequest);
router.get('/permissions', superAdminController.getPermissionsMatrix);
router.put('/permissions/:roleName', superAdminController.updateRolePermissions);
router.get('/content', superAdminController.getWebsiteContents);
router.put('/content/:contentKey', superAdminController.updateWebsiteContent);
router.get('/activity-logs', superAdminController.getActivityLogs);

module.exports = router;