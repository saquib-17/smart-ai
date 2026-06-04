const User = require('../models/User');
const Attendance = require('../models/Attendance');
const AttendanceSession = require('../models/AttendanceSession');
const logAction = require('../utils/logger');

// @desc    Get teacher profile and assigned subjects
// @route   GET /api/teacher/profile
// @access  Private (Teacher)
exports.getProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select('-password');
        // In a full system, subjects would be in the DB. 
        // For this project, we'll return a standard set of subjects for the teacher.
        const subjects = [
            'Artificial Intelligence',
            'PHP Programming',
            'Fundamentals of Data Science',
            'Web Content Management',
        ];
        res.status(200).json({ success: true, user, subjects });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Update teacher profile
// @route   PUT /api/teacher/profile
// @access  Private (Teacher)
exports.updateProfile = async (req, res) => {
    try {
        const { fullName } = req.body;
        
        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'Teacher Not Found' });
        }

        if (fullName) user.fullName = fullName;
        
        await user.save();
        res.status(200).json({ success: true, message: 'Profile Updated ✅', user });
    } catch (err) {
        console.error('Update profile error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Start an attendance session (Original method)
// @route   POST /api/teacher/start-session
// @access  Private (Teacher)
exports.startSession = async (req, res) => {
    try {
        const { subject, location, duration } = req.body;

        if (!subject || !location || !duration) {
            return res.status(400).json({ success: false, message: 'Please provide subject, location, and duration' });
        }

        // Deactivate any existing active sessions for this teacher
        await AttendanceSession.updateMany(
            { teacher: req.user.id, isActive: true },
            { isActive: false }
        );

        const endTime = new Date(Date.now() + duration * 60 * 1000);

        const session = await AttendanceSession.create({
            teacher: req.user.id,
            subject,
            latitude: location.lat,
            longitude: location.lng,
            radius: req.body.radius ? parseInt(req.body.radius) : 35,
            endTime
        });

        res.status(200).json({ success: true, session });
    } catch (err) {
        console.error('Start session error:', err);
        res.status(500).json({ success: false, message: 'Server error starting session' });
    }
};

// @desc    Create a class session (New method)
// @route   POST /api/teacher/create-class
// @access  Private (Teacher)
exports.createClass = async (req, res) => {
    try {
        const { subject, duration, startTime, endTime, latitude, longitude } = req.body;

        if (!subject || !latitude || !longitude) {
            return res.status(400).json({ success: false, message: 'Missing required fields (subject, latitude, longitude)' });
        }

        // Deactivate any existing active sessions for this teacher
        await AttendanceSession.updateMany(
            { teacher: req.user.id, isActive: true },
            { isActive: false }
        );

        let finalStartTime = startTime ? new Date(startTime) : new Date();
        let finalEndTime;

        if (endTime) {
            finalEndTime = new Date(endTime);
        } else if (duration) {
            finalEndTime = new Date(finalStartTime.getTime() + duration * 60 * 1000);
        } else {
            return res.status(400).json({ success: false, message: 'Please provide duration or endTime' });
        }

        const session = await AttendanceSession.create({
            teacher: req.user.id,
            subject,
            latitude,
            longitude,
            startTime: finalStartTime,
            endTime: finalEndTime,
            radius: req.body.radius ? parseInt(req.body.radius) : 35,
            isActive: true
        });

        const teacherDoc = await User.findById(req.user.id);
        if (teacherDoc) {
            await logAction(teacherDoc.fullName, 'teacher', 'Create Session', 'success', `Created session for ${subject}`);
        }

        res.status(200).json({ success: true, message: 'Class session created!', session });
    } catch (err) {
        console.error('Create class error:', err);
        res.status(500).json({ success: false, message: 'Server error creating class' });
    }
};

// @desc    Get active session for a teacher
// @route   GET /api/teacher/active-session
// @access  Private (Teacher)
exports.getActiveSession = async (req, res) => {
    try {
        const session = await AttendanceSession.findOne({
            teacher: req.user.id,
            isActive: true,
            endTime: { $gt: new Date() }
        });

        if (!session) {
            return res.status(200).json({ success: false, message: 'No active session' });
        }

        // Count how many students have checked in
        const checkInCount = await Attendance.countDocuments({ session: session._id });

        res.status(200).json({ success: true, session, checkInCount });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    End an active session
// @route   POST /api/teacher/end-session
// @access  Private (Teacher)
exports.endSession = async (req, res) => {
    try {
        const { sessionId } = req.body;
        const session = await AttendanceSession.findByIdAndUpdate(sessionId, { isActive: false });
        
        const teacherDoc = await User.findById(req.user.id);
        if (teacherDoc && session) {
            await logAction(teacherDoc.fullName, 'teacher', 'End Session', 'success', `Ended session for ${session.subject}`);
        }
        
        res.status(200).json({ success: true, message: 'Session ended' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error ending session' });
    }
};

// @desc    Get attendance history for teacher's subjects
// @route   GET /api/teacher/history
// @access  Private (Teacher)
exports.getHistory = async (req, res) => {
    try {
        // Find sessions started by this teacher
        const sessions = await AttendanceSession.find({ teacher: req.user.id }).sort({ createdAt: -1 }).limit(20);
        const sessionIds = sessions.map(s => s._id);

        // Get all attendance records for these sessions
        const records = await Attendance.find({ session: { $in: sessionIds } })
            .populate('user', 'fullName email studentId')
            .sort({ createdAt: -1 });

        res.status(200).json({ success: true, sessions, records });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Manual attendance marking
// @route   POST /api/teacher/manual-mark
// @access  Private (Teacher)
exports.manualMark = async (req, res) => {
    try {
        const { studentId, subject, sessionId, status, date } = req.body;

        const student = await User.findById(studentId);
        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        const attendance = await Attendance.create({
            user: student._id,
            subject,
            session: sessionId || null,
            status: status || 'Present',
            method: 'Teacher Manual Mark',
            createdAt: date || new Date()
        });

        res.status(200).json({ success: true, message: 'Attendance marked successfully', attendance });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Get all students for lookup
// @route   GET /api/teacher/students
// @access  Private (Teacher)
exports.getStudents = async (req, res) => {
    try {
        const students = await User.find({ role: 'student' }).select('fullName email studentId faceData');
        res.status(200).json({ success: true, students });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};
// @desc    Get detailed analytics for a specific student
// @route   GET /api/teacher/student-analytics/:studentId
// @access  Private (Teacher)
exports.getStudentAnalytics = async (req, res) => {
    try {
        const { studentId } = req.params;
        const student = await User.findById(studentId).select('fullName email');
        if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

        // Get all sessions for this teacher
        const sessions = await AttendanceSession.find({ teacher: req.user.id });
        const sessionIds = sessions.map(s => s._id);

        // Get student's attendance for these sessions
        const records = await Attendance.find({ 
            user: studentId, 
            session: { $in: sessionIds } 
        }).sort({ createdAt: -1 });

        // Group by subject to get %
        const subjects = [...new Set(sessions.map(s => s.subject))];
        const stats = subjects.map(sub => {
            const subSessions = sessions.filter(s => s.subject === sub);
            const subRecords = records.filter(r => r.subject === sub);
            return {
                subject: sub,
                total: subSessions.length,
                present: subRecords.filter(r => r.status === 'Present').length,
                percent: subSessions.length > 0 ? Math.round((subRecords.filter(r => r.status === 'Present').length / subSessions.length) * 100) : 0
            };
        });

        res.status(200).json({ success: true, student, stats, history: records.slice(0, 10) });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Get average attendance per subject for the teacher
// @route   GET /api/teacher/subject-averages
// @access  Private (Teacher)
exports.getSubjectAverages = async (req, res) => {
    try {
        const sessions = await AttendanceSession.find({ teacher: req.user.id });
        const sessionIds = sessions.map(s => s._id);
        const records = await Attendance.find({ session: { $in: sessionIds } });

        const subjects = [...new Set(sessions.map(s => s.subject))];
        const averages = subjects.map(sub => {
            const subSessions = sessions.filter(s => s.subject === sub);
            const subSessionIds = subSessions.map(s => s._id);
            const subRecords = records.filter(r => subSessionIds.some(id => id.equals(r.session)));
            
            // Total possible check-ins across all sessions of this subject
            // This is complex without a "Student-Subject" mapping. 
            // For now, we'll average the check-in counts per session.
            const totalCheckins = subRecords.length;
            const avgCheckins = subSessions.length > 0 ? Math.round(totalCheckins / subSessions.length) : 0;

            return { subject: sub, average: avgCheckins };
        });

        res.status(200).json({ success: true, averages });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};
