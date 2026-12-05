const express = require('express');
const userController = require('../controllers/userController');
const authController = require('../controllers/authController');

const router = express.Router();

router.get('/search', userController.searchUsers);
router.put('/profile', authController.updateProfile);

module.exports = router;
