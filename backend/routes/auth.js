const express = require('express');
const { register, login, verifyEmail } = require('../controllers/auth');
const { protect, enrollFace } = require('../middleware/auth');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/verify/:token', verifyEmail);
router.post('/enroll-face', protect, enrollFace);

module.exports = router;
