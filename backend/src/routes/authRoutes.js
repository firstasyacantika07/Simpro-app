const express = require('express');
const authController = require('../controllers/authController');
const { authenticateToken } = require('../middleware/authMiddleware');
const {
    loginRateLimitMiddleware,
    forgotPasswordRateLimitMiddleware,
    resetPasswordRateLimitMiddleware,
} = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.post('/login', loginRateLimitMiddleware, authController.login);
router.post('/register', authController.register);
router.post('/forgot-password', forgotPasswordRateLimitMiddleware, authController.requestPasswordReset);
router.get('/reset-password/validate', resetPasswordRateLimitMiddleware, authController.validateResetPasswordToken);
router.post('/reset-password', resetPasswordRateLimitMiddleware, authController.resetPassword);
router.get('/verify-invite', authController.verifyInvite);
router.post('/refresh', authController.refresh);
router.post('/activity', authenticateToken, authController.recordSessionActivity);
router.post('/logout', authController.logout);
router.get('/profile', authController.getProfile);
router.put('/profile', authenticateToken, authController.updateProfile);
router.get('/me', authenticateToken, authController.getProfile);

module.exports = router;
