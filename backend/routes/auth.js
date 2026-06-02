const express = require('express');
const { register, login, verifyEmail, forgotPassword, verifyOtp, resetPassword } = require('../controllers/auth');
const { protect, enrollFace } = require('../middleware/auth');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/enroll-face', protect, enrollFace);

// Password recovery routes
router.post('/forgot-password', forgotPassword);
router.post('/verify-otp', verifyOtp);
router.post('/reset-password', resetPassword);

module.exports = router;
