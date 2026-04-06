const User = require('../models/User');
const Attendance = require('../models/Attendance');

// @desc    Get student profile
// @route   GET /api/student/profile
// @access  Private
exports.getProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select('-password');
        res.status(200).json({ success: true, user });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Update student profile
// @route   PUT /api/student/profile
// @access  Private
exports.updateProfile = async (req, res) => {
    try {
        const { fullName, phone, department, semester, profileImage } = req.body;

        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        user.fullName = fullName || user.fullName;
        user.phone = phone !== undefined ? phone : user.phone;
        user.department = department !== undefined ? department : user.department;
        user.semester = semester !== undefined ? semester : user.semester;
        user.profileImage = profileImage !== undefined ? profileImage : user.profileImage;

        await user.save();

        res.status(200).json({
            success: true, user: {
                fullName: user.fullName,
                email: user.email,
                phone: user.phone,
                department: user.department,
                semester: user.semester,
                profileImage: user.profileImage,
                role: user.role
            }
        });
    } catch (err) {
        console.error('Update profile error:', err);
        res.status(500).json({ success: false, message: 'Server error updating profile' });
    }
};

// @desc    Get dashboard stats (mocked for now)
// @route   GET /api/student/dashboard
// @access  Private
exports.getDashboardStats = async (req, res) => {
    try {
        // Return mock data for the dashboard charts and widgets
        res.status(200).json({
            success: true,
            stats: {
                totalClasses: 48,
                present: 42,
                absent: 6,
                attendancePct: 87.5
            },
            monthlyTrend: {
                labels: ['Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb'],
                data: [95, 88, 92, 85, 90, 87.5]
            },
            subjectDistribution: [
                { subject: 'Machine Learning', present: 12, total: 14 },
                { subject: 'Data Structures', present: 10, total: 10 },
                { subject: 'Web Engineering', present: 11, total: 12 },
                { subject: 'Mathematics', present: 9, total: 12 }
            ],
            weeklyPattern: {
                labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
                data: [100, 80, 100, 90, 70]
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Mark attendance
// @route   POST /api/student/mark-attendance
// @access  Private
exports.markAttendance = async (req, res) => {
    try {
        const { subject, location, confidenceScore, method, sessionId } = req.body;

        if (!subject) {
            return res.status(400).json({ success: false, message: 'Subject is required' });
        }

        const attendance = await Attendance.create({
            user: req.user._id,
            subject,
            location,
            confidenceScore,
            method: method || 'Face + GPS',
            status: 'Present',
            session: sessionId
        });

        res.status(200).json({
            success: true,
            message: 'Attendance marked successfully',
            data: attendance
        });
    } catch (err) {
        console.error('Mark attendance error:', err);
        res.status(500).json({ success: false, message: 'Server error marking attendance' });
    }
};

// @desc    Get attendance history for student
// @route   GET /api/student/attendance-history
// @access  Private
exports.getAttendanceHistory = async (req, res) => {
    try {
        const history = await Attendance.find({ user: req.user._id })
            .sort({ createdAt: -1 })
            .limit(50);

        res.status(200).json({
            success: true,
            count: history.length,
            data: history
        });
    } catch (err) {
        console.error('Get history error:', err);
        res.status(500).json({ success: false, message: 'Server error fetching history' });
    }
};
// @desc    Get active attendance sessions for student
// @route   GET /api/student/active-sessions
// @access  Private
exports.getActiveSessions = async (req, res) => {
    try {
        // Find all active sessions that haven't expired
        // In a more complex system, we'd filter by student's enrolled subjects
        const sessions = await AttendanceSession.find({
            isActive: true,
            endTime: { $gt: new Date() }
        }).sort({ createdAt: -1 });

        res.status(200).json({ success: true, count: sessions.length, sessions });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error fetching active sessions' });
    }
};
