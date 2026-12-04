const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/authMiddleware');
const invitationController = require('../controllers/invitationController');

router.use(authenticateToken);

router.get('/mine', invitationController.getMyPendingInvitations);
router.post('/:id/accept', invitationController.acceptMyInvitation);
router.post('/:id/reject', invitationController.rejectMyInvitation);

router.get('/notifications', invitationController.getMyNotifications);
router.patch('/notifications/read-all', invitationController.markAllNotificationsRead);
router.patch('/notifications/:notifId/read', invitationController.markNotificationRead);

module.exports = router;
