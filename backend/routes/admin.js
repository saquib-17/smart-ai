const express = require('express');
const router = express.Router();
const {
    login,
    getProfile,
    updateProfile,
    getAnalytics,
    
    // Students
    getStudents,
    addStudent,
    updateStudent,
    deleteStudent,
    resetStudentPassword,
    resetStudentFace,
    
    // Teachers
    getTeachers,
    addTeacher,
    updateTeacher,
    deleteTeacher,
    resetTeacherPassword,
    
    // Attendance
    getAttendance,
    updateAttendance,
    deleteAttendance,
    
    // Sessions
    getSessions,
    endSession,
    deleteSession,
    
    // Departments
    getDepartments,
    addDepartment,
    updateDepartment,
    deleteDepartment,
    
    // Subjects
    getSubjects,
    addSubject,
    updateSubject,
    deleteSubject,
    
    // Announcements
    sendAnnouncement,
    
    // Audit Logs
    getAuditLogs,
    
    // Settings
    getSystemSettings,
    updateSystemSettings
} = require('../controllers/admin');
const { protectAdmin } = require('../middleware/adminAuth');

// ── Public Routes ────────────────────────────────────────────
router.post('/login', login);

// ── Protected Routes (Admin access only) ──────────────────────
router.use(protectAdmin);

// Profile
router.get('/profile', getProfile);
router.put('/profile', updateProfile);

// Analytics
router.get('/analytics', getAnalytics);

// Students CRUD
router.get('/students', getStudents);
router.post('/students', addStudent);
router.put('/students/:id', updateStudent);
router.delete('/students/:id', deleteStudent);
router.post('/students/:id/reset-password', resetStudentPassword);
router.post('/students/:id/reset-face', resetStudentFace);

// Teachers CRUD
router.get('/teachers', getTeachers);
router.post('/teachers', addTeacher);
router.put('/teachers/:id', updateTeacher);
router.delete('/teachers/:id', deleteTeacher);
router.post('/teachers/:id/reset-password', resetTeacherPassword);

// Attendance
router.get('/attendance', getAttendance);
router.put('/attendance/:id', updateAttendance);
router.delete('/attendance/:id', deleteAttendance);

// Sessions
router.get('/sessions', getSessions);
router.post('/sessions/:id/end', endSession);
router.delete('/sessions/:id', deleteSession);

// Departments
router.get('/departments', getDepartments);
router.post('/departments', addDepartment);
router.put('/departments/:id', updateDepartment);
router.delete('/departments/:id', deleteDepartment);

// Subjects
router.get('/subjects', getSubjects);
router.post('/subjects', addSubject);
router.put('/subjects/:id', updateSubject);
router.delete('/subjects/:id', deleteSubject);

// Announcements
router.post('/announcements', sendAnnouncement);

// Audit Logs
router.get('/audit-logs', getAuditLogs);

// Settings
router.get('/settings', getSystemSettings);
router.put('/settings', updateSystemSettings);

module.exports = router;
