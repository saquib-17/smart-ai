const User = require('../models/User');
const Attendance = require('../models/Attendance');
const AttendanceSession = require('../models/AttendanceSession');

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
                role: user.role,
                studentId: user.studentId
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
        const now = new Date();
        const studentId = req.user.id;

        // Fetch all ended sessions
        const endedSessions = await AttendanceSession.find({
            $or: [
                { endTime: { $lt: now } },
                { isActive: false }
            ]
        });
        const endedSessionIds = endedSessions.map(s => s._id);

        // Fetch all student's attendance records
        const presentRecords = await Attendance.find({
            user: studentId,
            status: 'Present'
        });
        const presentSessionIds = new Set(presentRecords.map(r => r.session ? r.session.toString() : ''));

        // Fetch active sessions where the student has marked attendance
        const activeSessionsMarked = await AttendanceSession.find({
            isActive: true,
            endTime: { $gte: now },
            _id: { $in: Array.from(presentSessionIds) }
        });

        // totalClasses = all ended sessions + active sessions they attended
        const totalClasses = endedSessions.length + activeSessionsMarked.length;
        const present = presentRecords.length;
        const absent = Math.max(0, totalClasses - present);
        const attendancePct = totalClasses > 0 ? Math.round((present / totalClasses) * 100 * 10) / 10 : 0;

        // 1. Monthly Trend (last 6 months)
        const monthlyTrend = {
            labels: [],
            data: []
        };
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        
        for (let i = 5; i >= 0; i--) {
            const d = new Date();
            d.setMonth(d.getMonth() - i);
            const year = d.getFullYear();
            const month = d.getMonth();
            
            const startOfMonth = new Date(year, month, 1);
            const endOfMonth = new Date(year, month + 1, 0, 23, 59, 59, 999);
            
            // Sessions created in this month
            const monthSessions = await AttendanceSession.find({
                $or: [
                    { startTime: { $gte: startOfMonth, $lte: endOfMonth } },
                    { createdAt: { $gte: startOfMonth, $lte: endOfMonth } }
                ]
            });
            const monthSessionIds = monthSessions.map(s => s._id);
            
            const endedMonthSessions = monthSessions.filter(s => s.endTime < now || !s.isActive);
            const monthPresentRecords = presentRecords.filter(r => r.session && monthSessionIds.some(id => id.equals(r.session)));
            const presentIds = new Set(monthPresentRecords.map(r => r.session.toString()));
            
            const activeMarked = monthSessions.filter(s => s.endTime >= now && s.isActive && presentIds.has(s._id.toString()));
            
            const totalInMonth = endedMonthSessions.length + activeMarked.length;
            const presentInMonth = monthPresentRecords.length;
            
            monthlyTrend.labels.push(monthNames[month]);
            if (totalInMonth === 0) {
                monthlyTrend.data.push(0);
            } else {
                monthlyTrend.data.push(Math.round((presentInMonth / totalInMonth) * 100));
            }
        }

        // 2. Subject Distribution
        const allSessions = await AttendanceSession.find({});
        const subjects = [...new Set(allSessions.map(s => s.subject))];
        
        const subjectDistribution = [];
        for (const sub of subjects) {
            const subSessions = allSessions.filter(s => s.subject === sub);
            const subSessionIds = subSessions.map(s => s._id);
            
            const endedSubSessions = subSessions.filter(s => s.endTime < now || !s.isActive);
            const presentSubRecords = presentRecords.filter(r => r.subject === sub);
            const presentIds = new Set(presentSubRecords.map(r => r.session ? r.session.toString() : ''));
            
            const activeMarked = subSessions.filter(s => s.endTime >= now && s.isActive && presentIds.has(s._id.toString()));
            const total = endedSubSessions.length + activeMarked.length;
            const presentCount = presentSubRecords.length;
            
            if (total > 0) {
                subjectDistribution.push({
                    subject: sub,
                    present: presentCount,
                    total: total
                });
            }
        }

        // 3. Weekly Pattern
        const weeklyPattern = {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
            data: [0, 0, 0, 0, 0]
        };
        const dayIndices = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4 }; // Mon=1, Tue=2, Wed=3, Thu=4, Fri=5
        const totals = [0, 0, 0, 0, 0];
        const presents = [0, 0, 0, 0, 0];
        
        for (const session of allSessions) {
            const day = new Date(session.startTime).getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
            if (day >= 1 && day <= 5) {
                const idx = dayIndices[day];
                const isEnded = session.endTime < now || !session.isActive;
                const isMarked = presentSessionIds.has(session._id.toString());
                
                if (isEnded || isMarked) {
                    totals[idx]++;
                    if (isMarked) {
                        presents[idx]++;
                    }
                }
            }
        }
        
        for (let i = 0; i < 5; i++) {
            weeklyPattern.data[i] = totals[i] > 0 ? Math.round((presents[i] / totals[i]) * 100) : 0;
        }

        res.status(200).json({
            success: true,
            stats: {
                totalClasses,
                present,
                absent,
                attendancePct
            },
            monthlyTrend,
            subjectDistribution,
            weeklyPattern
        });

    } catch (err) {
        console.error('Error fetching dashboard stats:', err);
        res.status(500).json({ success: false, message: 'Server error fetching stats' });
    }
};


// @desc    Get attendance history for student
// @route   GET /api/student/attendance-history
// @access  Private
exports.getAttendanceHistory = async (req, res) => {
    try {
        // ✅ SAFETY CHECK
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "User not authenticated"
            });
        }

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
        const sessions = await AttendanceSession.find({
            isActive: true,
            endTime: { $gt: new Date() }
        }).sort({ createdAt: -1 });

        const enrichedSessions = await Promise.all(sessions.map(async (session) => {
            const todayStart = new Date();
            todayStart.setHours(0,0,0,0);
            const todayEnd = new Date();
            todayEnd.setHours(23,59,59,999);

            const attendanceExists = await Attendance.findOne({
                user: req.user._id,
                session: session._id,
                subject: session.subject,
                createdAt: { $gte: todayStart, $lte: todayEnd }
            });

            return {
                ...session.toObject(),
                alreadyMarked: !!attendanceExists
            };
        }));

        res.status(200).json({ success: true, count: enrichedSessions.length, sessions: enrichedSessions });
    } catch (err) {
        console.error('Error fetching active sessions:', err);
        res.status(500).json({ success: false, message: 'Server error fetching active sessions' });
    }
};


// @desc    Validate student location for attendance (Step 1)
// @route   POST /api/student/validate-location
// @access  Private (Student)
exports.validateLocation = async (req, res) => {
    try {
        const { latitude, longitude, sessionId } = req.body;

        if (!latitude || !longitude || !sessionId) {
            return res.status(400).json({ success: false, message: 'Missing required location data' });
        }

        const session = await AttendanceSession.findById(sessionId);
        if (!session || !session.isActive) {
            return res.status(404).json({ success: false, message: 'Active session not found' });
        }

        const distance = getDistance(latitude, longitude, session.latitude, session.longitude);
        const radius = session.radius || 45;
        const tolerance = 5; // 5 meters tolerance

        const isWithinRange = distance <= (radius + tolerance);

        res.status(200).json({
            success: isWithinRange,
            distance: Math.round(distance * 10) / 10,
            allowedRadius: radius + tolerance,
            message: isWithinRange ? 'Location validated' : `Out of range by ${Math.round(distance - radius)}m`
        });

    } catch (err) {
        console.error('Location validation error:', err);
        res.status(500).json({ success: false, message: 'Error validating location' });
    }
};

// @desc    Mark attendance for student (Step 2)
// @route   POST /api/student/mark-attendance
// @access  Private (Student)
exports.markAttendance = async (req, res) => {
    try {
        const { sessionId, confidenceScore, method, latitude, longitude } = req.body;

        if (!sessionId || confidenceScore === undefined || !method) {
            return res.status(400).json({ success: false, message: 'Missing required attendance data' });
        }

        const session = await AttendanceSession.findById(sessionId);
        if (!session || !session.isActive) {
            return res.status(404).json({ success: false, message: 'Active session not found' });
        }

        // Verify location again (double check)
        const distance = getDistance(latitude, longitude, session.latitude, session.longitude);
        const radius = session.radius || 45;
        const tolerance = 5;

        if (distance > (radius + tolerance)) {
            return res.status(400).json({
                success: false,
                message: 'Location validation failed. Please try again.'
            });
        }

        // Check if already marked
        const existingAttendance = await Attendance.findOne({
            user: req.user.id,
            session: sessionId
        });

        if (existingAttendance) {
            return res.status(400).json({
                success: false,
                message: 'Attendance already marked for this session'
            });
        }

        const student = await User.findById(req.user.id);

        // Create attendance record
        const attendance = new Attendance({
            user: req.user.id,
            studentId: student.studentId,
            studentName: student.fullName,
            session: sessionId,
            subject: session.subject,
            department: session.department,
            semester: session.semester,
            confidenceScore: Math.round(confidenceScore * 100),
            method: method,
            location: {
                latitude: latitude,
                longitude: longitude,
                distance: Math.round(distance * 10) / 10
            },
            status: 'Present'
        });

        await attendance.save();

        // Update session stats
        session.totalMarked++;
        await session.save();

        res.status(201).json({
            success: true,
            message: 'Attendance marked successfully!',
            attendance
        });

    } catch (err) {
        console.error('Mark attendance error:', err);
        res.status(500).json({ success: false, message: 'Error marking attendance' });
    }
};

// Helper function for distance calculation
const getDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3; // Earth radius in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
};