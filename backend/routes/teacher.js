const express = require('express');
const router = express.Router();
const { getProfile, updateProfile, startSession, createClass, getActiveSession, endSession, getHistory, manualMark, getStudents, getStudentAnalytics, getSubjectAverages } = require('../controllers/teacher.js');
const { protect, authorize } = require('../middleware/auth');

// All routes here are protected and restricted to teachers
router.use(protect);
router.use(authorize('teacher'));

router.get('/profile', getProfile);
router.put('/profile', updateProfile);
router.post('/start-session', startSession);
router.post('/create-class', createClass);
router.get('/active-session', getActiveSession);
router.post('/end-session', endSession);
router.get('/history', getHistory);
router.post('/manual-mark', manualMark);
router.get('/students', getStudents);
router.get('/student-analytics/:studentId', getStudentAnalytics);
router.get('/subject-averages', getSubjectAverages);

module.exports = router;
