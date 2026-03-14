const express = require('express');
const { getProfile, updateProfile, getDashboardStats, markAttendance, getAttendanceHistory } = require('../controllers/student');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.get('/profile', protect, getProfile);
router.put('/profile', protect, updateProfile);
router.get('/dashboard', protect, getDashboardStats);
router.post('/mark-attendance', protect, markAttendance);
router.get('/attendance-history', protect, getAttendanceHistory);

module.exports = router;
