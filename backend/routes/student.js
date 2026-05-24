const express = require('express');
const { getProfile, updateProfile, getDashboardStats, markAttendance, getAttendanceHistory, getActiveSessions, validateLocation } = require('../controllers/student');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.get('/profile', protect, getProfile);
router.put('/profile', protect, updateProfile);
router.get('/dashboard', protect, getDashboardStats);
router.post('/mark-attendance', protect, markAttendance);
router.post('/validate-location', protect, validateLocation);
router.get('/attendance-history', protect, getAttendanceHistory);
router.get('/active-sessions', protect, getActiveSessions);

module.exports = router;
