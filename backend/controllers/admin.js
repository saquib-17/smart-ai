const Admin = require('../models/Admin');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const AttendanceSession = require('../models/AttendanceSession');
const Department = require('../models/Department');
const Subject = require('../models/Subject');
const SystemSettings = require('../models/SystemSettings');
const AuditLog = require('../models/AuditLog');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const logAction = require('../utils/logger');
const sendEmail = require('../utils/sendEmail');

// Helper to get system settings
const getSettings = async () => {
    let settings = await SystemSettings.findOne({ key: 'main_settings' });
    if (!settings) {
        settings = await SystemSettings.create({ key: 'main_settings' });
    }
    return settings;
};

// ── AUTHENTICATION ───────────────────────────────────────────

exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;

        const admin = await Admin.findOne({ email });
        if (!admin) {
            await logAction(email, 'admin', 'Login', 'failed', 'Admin not found');
            return res.status(401).json({ success: false, message: 'Invalid credentials' });
        }

        const isMatch = await bcrypt.compare(password, admin.password);
        if (!isMatch) {
            await logAction(admin.fullName, 'admin', 'Login', 'failed', 'Password mismatch');
            return res.status(401).json({ success: false, message: 'Invalid credentials' });
        }

        const payload = { user: { id: admin.id, role: 'admin' } };
        const settings = await getSettings();
        const token = jwt.sign(payload, process.env.JWT_SECRET, {
            expiresIn: settings.jwtExpiry || '24h'
        });

        await logAction(admin.fullName, 'admin', 'Login', 'success', 'Admin login successful');

        res.status(200).json({
            success: true,
            token,
            admin: {
                id: admin._id,
                fullName: admin.fullName,
                email: admin.email,
                role: 'admin'
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getProfile = async (req, res) => {
    try {
        const admin = await Admin.findById(req.admin.id).select('-password');
        res.status(200).json({ success: true, admin });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const { fullName, phone, password } = req.body;
        const admin = await Admin.findById(req.admin.id);
        
        if (!admin) {
            return res.status(404).json({ success: false, message: 'Admin not found' });
        }

        if (fullName) admin.fullName = fullName;
        if (phone !== undefined) admin.phone = phone;
        if (password) {
            const salt = await bcrypt.genSalt(10);
            admin.password = await bcrypt.hash(password, salt);
            await logAction(admin.fullName, 'admin', 'Password Reset', 'success', 'Admin changed password');
        }

        await admin.save();
        await logAction(admin.fullName, 'admin', 'Profile Update', 'success', 'Updated details');
        
        res.status(200).json({ success: true, message: 'Profile updated successfully ✅', admin });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── ANALYTICS & DASHBOARD ────────────────────────────────────

exports.getAnalytics = async (req, res) => {
    try {
        const totalStudents = await User.countDocuments({ role: 'student' });
        const totalTeachers = await User.countDocuments({ role: 'teacher' });
        const totalDepartments = await Department.countDocuments({});
        const totalSubjects = await Subject.countDocuments({});
        
        const activeSessions = await AttendanceSession.countDocuments({
            isActive: true,
            endTime: { $gt: new Date() }
        });

        // Today's attendance
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const todayAttendance = await Attendance.countDocuments({
            createdAt: { $gte: startOfDay },
            status: 'Present'
        });

        // Face Enrolled
        const faceEnrolled = await User.countDocuments({
            role: 'student',
            faceData: { $exists: true, $not: { $size: 0 } }
        });

        // Overall Attendance %
        const totalRecords = await Attendance.countDocuments({});
        const presentRecords = await Attendance.countDocuments({ status: 'Present' });
        const overallAttendancePct = totalRecords > 0 ? Math.round((presentRecords / totalRecords) * 100) : 0;

        // Dynamic Chart Feeds (Aggregations)
        
        // 1. Weekly Trends (Last 7 Days)
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
        sevenDaysAgo.setHours(0, 0, 0, 0);

        const weeklyAgg = await Attendance.aggregate([
            { $match: { createdAt: { $gte: sevenDaysAgo } } },
            { $group: {
                _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
                total: { $sum: 1 },
                present: { $sum: { $cond: [{ $eq: ["$status", "Present"] }, 1, 0] } }
            }}
        ]);
        
        let trendsLabels = [];
        let trendsData = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const dateStr = d.toISOString().split('T')[0];
            const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
            trendsLabels.push(dayName);
            const found = weeklyAgg.find(x => x._id === dateStr);
            const pct = found && found.total > 0 ? Math.round((found.present / found.total) * 100) : 0;
            trendsData.push(pct);
        }

        // 2. Department Wise
        const deptAgg = await User.aggregate([
            { $match: { role: 'student', department: { $ne: '' } } },
            { $lookup: {
                from: 'attendances',
                localField: '_id',
                foreignField: 'user',
                as: 'attendances'
            }},
            { $unwind: { path: "$attendances", preserveNullAndEmptyArrays: true } },
            { $group: {
                _id: "$department",
                total: { $sum: { $cond: [{ $ifNull: ["$attendances._id", false] }, 1, 0] } },
                present: { $sum: { $cond: [{ $eq: ["$attendances.status", "Present"] }, 1, 0] } }
            }},
            { $project: {
                dept: "$_id",
                pct: { $cond: [{ $gt: ["$total", 0] }, { $round: [{ $multiply: [{ $divide: ["$present", "$total"] }, 100] }, 0] }, 0] }
            }}
        ]);
        const deptWise = {
            labels: deptAgg.length > 0 ? deptAgg.map(d => d.dept || 'Unknown') : ['No Data'],
            data: deptAgg.length > 0 ? deptAgg.map(d => d.pct) : [0]
        };

        // 3. Teacher Activity
        const teacherAgg = await AttendanceSession.aggregate([
            { $group: { _id: "$teacher", count: { $sum: 1 } } },
            { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "teacherDoc" } },
            { $unwind: "$teacherDoc" },
            { $sort: { count: -1 } },
            { $limit: 5 }
        ]);
        const teacherActivity = {
            labels: teacherAgg.length > 0 ? teacherAgg.map(t => t.teacherDoc.fullName) : ['No Data'],
            data: teacherAgg.length > 0 ? teacherAgg.map(t => t.count) : [0]
        };

        // 4. Subject Wise
        const subjectAgg = await Attendance.aggregate([
            { $group: { 
                _id: "$subject", 
                total: { $sum: 1 },
                present: { $sum: { $cond: [{ $eq: ["$status", "Present"] }, 1, 0] } }
            }},
            { $project: {
                subject: "$_id",
                pct: { $cond: [{ $gt: ["$total", 0] }, { $round: [{ $multiply: [{ $divide: ["$present", "$total"] }, 100] }, 0] }, 0] }
            }},
            { $sort: { pct: -1 } },
            { $limit: 5 }
        ]);
        const subjectWise = {
            labels: subjectAgg.length > 0 ? subjectAgg.map(s => s.subject) : ['No Data'],
            data: subjectAgg.length > 0 ? subjectAgg.map(s => s.pct) : [0]
        };

        // 5. Monthly Report
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
        sixMonthsAgo.setDate(1);
        sixMonthsAgo.setHours(0,0,0,0);

        const monthlyAgg = await Attendance.aggregate([
            { $match: { createdAt: { $gte: sixMonthsAgo } } },
            { $group: {
                _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
                total: { $sum: 1 },
                present: { $sum: { $cond: [{ $eq: ["$status", "Present"] }, 1, 0] } }
            }}
        ]);
        
        let monthlyLabels = [];
        let monthlyData = [];
        for (let i = 5; i >= 0; i--) {
            const d = new Date();
            d.setMonth(d.getMonth() - i);
            const monthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            const monthName = d.toLocaleDateString('en-US', { month: 'short' });
            monthlyLabels.push(monthName);
            const found = monthlyAgg.find(x => x._id === monthStr);
            const pct = found && found.total > 0 ? Math.round((found.present / found.total) * 100) : 0;
            monthlyData.push(pct);
        }
        const monthlyReport = { labels: monthlyLabels, data: monthlyData };

        // 6. Semester Chart (for Analytics page)
        const semAgg = await User.aggregate([
            { $match: { role: 'student', semester: { $ne: '' } } },
            { $lookup: {
                from: 'attendances',
                localField: '_id',
                foreignField: 'user',
                as: 'attendances'
            }},
            { $unwind: { path: "$attendances", preserveNullAndEmptyArrays: true } },
            { $group: {
                _id: "$semester",
                total: { $sum: { $cond: [{ $ifNull: ["$attendances._id", false] }, 1, 0] } },
                present: { $sum: { $cond: [{ $eq: ["$attendances.status", "Present"] }, 1, 0] } }
            }},
            { $project: {
                sem: "$_id",
                pct: { $cond: [{ $gt: ["$total", 0] }, { $round: [{ $multiply: [{ $divide: ["$present", "$total"] }, 100] }, 0] }, 0] }
            }},
            { $sort: { sem: 1 } }
        ]);
        const semChart = {
            labels: semAgg.length > 0 ? semAgg.map(s => `Sem ${s.sem}`) : ['No Data'],
            data: semAgg.length > 0 ? semAgg.map(s => s.pct) : [0]
        };

        // 7. Method Chart (for Analytics page)
        const methodAgg = await Attendance.aggregate([
            { $group: { _id: "$method", count: { $sum: 1 } } }
        ]);
        let methodDataArray = [0, 0]; // [AI, Manual]
        methodAgg.forEach(m => {
            if (m._id === 'Manual') methodDataArray[1] += m.count;
            else methodDataArray[0] += m.count;
        });
        const methodChart = {
            labels: ['AI Face + GPS Geofence', 'Manual (Teacher Override)'],
            data: methodDataArray
        };

        res.status(200).json({
            success: true,
            stats: {
                totalStudents,
                totalTeachers,
                totalDepartments,
                totalSubjects,
                activeSessions,
                todayAttendance,
                faceEnrolled,
                overallAttendancePct
            },
            charts: {
                trends: { labels: trendsLabels, data: trendsData },
                deptWise,
                teacherActivity,
                subjectWise,
                monthlyReport,
                semChart,
                methodChart
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── STUDENT MANAGEMENT ───────────────────────────────────────

exports.getStudents = async (req, res) => {
    try {
        const students = await User.find({ role: 'student' }).select('-password');
        
        // Calculate average attendance for each student
        const studentList = await Promise.all(students.map(async (student) => {
            const total = await Attendance.countDocuments({ user: student._id });
            const present = await Attendance.countDocuments({ user: student._id, status: 'Present' });
            const attendancePct = total > 0 ? Math.round((present / total) * 100) : 0;
            
            return {
                ...student._doc,
                attendancePct,
                faceStatus: student.faceData && student.faceData.length > 0 ? 'Enrolled' : 'Not Enrolled'
            };
        }));

        res.status(200).json({ success: true, students: studentList });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.addStudent = async (req, res) => {
    try {
        const { fullName, email, password, department, semester, phone } = req.body;

        const exists = await User.findOne({ email });
        if (exists) {
            return res.status(400).json({ success: false, message: 'User already exists' });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const student = await User.create({
            fullName,
            email,
            password: hashedPassword,
            role: 'student',
            department,
            semester,
            phone,
            isVerified: true,
            isActive: true
        });

        await logAction(req.admin.fullName, 'admin', 'Create Student', 'success', `Created student ${fullName} (${email})`);
        res.status(201).json({ success: true, message: 'Student created successfully ✅', student });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.updateStudent = async (req, res) => {
    try {
        const { fullName, department, semester, phone, isActive } = req.body;
        const student = await User.findById(req.params.id);

        if (!student || student.role !== 'student') {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        if (fullName) student.fullName = fullName;
        if (department) student.department = department;
        if (semester) student.semester = semester;
        if (phone !== undefined) student.phone = phone;
        if (isActive !== undefined) student.isActive = isActive;

        await student.save();
        await logAction(req.admin.fullName, 'admin', 'Update Student', 'success', `Updated student ${student.email}`);
        
        res.status(200).json({ success: true, message: 'Student updated successfully ✅', student });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.deleteStudent = async (req, res) => {
    try {
        const student = await User.findById(req.params.id);
        if (!student || student.role !== 'student') {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        await User.findByIdAndDelete(req.params.id);
        // Clear related attendance records
        await Attendance.deleteMany({ user: req.params.id });

        await logAction(req.admin.fullName, 'admin', 'Delete Student', 'success', `Deleted student ${student.email}`);
        res.status(200).json({ success: true, message: 'Student and related attendance logs deleted ✅' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.resetStudentPassword = async (req, res) => {
    try {
        const { password } = req.body;
        const student = await User.findById(req.params.id);
        if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

        const salt = await bcrypt.genSalt(10);
        student.password = await bcrypt.hash(password, salt);
        await student.save();

        await logAction(req.admin.fullName, 'admin', 'Reset Student Password', 'success', `Password reset for student ${student.email}`);
        res.status(200).json({ success: true, message: 'Password updated successfully ✅' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.resetStudentFace = async (req, res) => {
    try {
        const student = await User.findById(req.params.id);
        if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

        student.faceData = [];
        await student.save();

        await logAction(req.admin.fullName, 'admin', 'Reset Face ID', 'success', `Facial embedding cleared for ${student.email}`);
        res.status(200).json({ success: true, message: 'Facial data cleared successfully ✅' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── TEACHER MANAGEMENT ───────────────────────────────────────

exports.getTeachers = async (req, res) => {
    try {
        const teachers = await User.find({ role: 'teacher' }).select('-password');
        res.status(200).json({ success: true, teachers });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.addTeacher = async (req, res) => {
    try {
        const { fullName, email, password, department, phone } = req.body;

        const exists = await User.findOne({ email });
        if (exists) {
            return res.status(400).json({ success: false, message: 'User already exists' });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const teacher = await User.create({
            fullName,
            email,
            password: hashedPassword,
            role: 'teacher',
            department,
            phone,
            isVerified: true,
            isActive: true
        });

        await logAction(req.admin.fullName, 'admin', 'Create Teacher', 'success', `Created teacher ${fullName} (${email})`);
        res.status(201).json({ success: true, message: 'Teacher created successfully ✅', teacher });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.updateTeacher = async (req, res) => {
    try {
        const { fullName, department, phone, isActive } = req.body;
        const teacher = await User.findById(req.params.id);

        if (!teacher || teacher.role !== 'teacher') {
            return res.status(404).json({ success: false, message: 'Teacher not found' });
        }

        if (fullName) teacher.fullName = fullName;
        if (department) teacher.department = department;
        if (phone !== undefined) teacher.phone = phone;
        if (isActive !== undefined) teacher.isActive = isActive;

        await teacher.save();
        await logAction(req.admin.fullName, 'admin', 'Update Teacher', 'success', `Updated teacher ${teacher.email}`);

        res.status(200).json({ success: true, message: 'Teacher updated successfully ✅', teacher });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.deleteTeacher = async (req, res) => {
    try {
        const teacher = await User.findById(req.params.id);
        if (!teacher || teacher.role !== 'teacher') {
            return res.status(404).json({ success: false, message: 'Teacher not found' });
        }

        await User.findByIdAndDelete(req.params.id);
        await logAction(req.admin.fullName, 'admin', 'Delete Teacher', 'success', `Deleted teacher ${teacher.email}`);
        res.status(200).json({ success: true, message: 'Teacher deleted successfully ✅' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.resetTeacherPassword = async (req, res) => {
    try {
        const { password } = req.body;
        const teacher = await User.findById(req.params.id);
        if (!teacher) return res.status(404).json({ success: false, message: 'Teacher not found' });

        const salt = await bcrypt.genSalt(10);
        teacher.password = await bcrypt.hash(password, salt);
        await teacher.save();

        await logAction(req.admin.fullName, 'admin', 'Reset Teacher Password', 'success', `Password reset for teacher ${teacher.email}`);
        res.status(200).json({ success: true, message: 'Password updated successfully ✅' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── ATTENDANCE MANAGEMENT ────────────────────────────────────

exports.getAttendance = async (req, res) => {
    try {
        const records = await Attendance.find({})
            .populate('user', 'fullName email department semester')
            .populate({
                path: 'session',
                populate: { path: 'teacher', select: 'fullName' }
            })
            .sort({ createdAt: -1 });

        res.status(200).json({ success: true, records });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.updateAttendance = async (req, res) => {
    try {
        const { status } = req.body;
        const record = await Attendance.findById(req.params.id).populate('user', 'fullName');
        
        if (!record) return res.status(404).json({ success: false, message: 'Record not found' });

        record.status = status;
        await record.save();

        await logAction(
            req.admin.fullName,
            'admin',
            'Update Attendance',
            'success',
            `Changed status of ${record.user.fullName} for ${record.subject} to ${status}`
        );

        res.status(200).json({ success: true, message: 'Attendance corrected successfully ✅', record });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.deleteAttendance = async (req, res) => {
    try {
        const record = await Attendance.findById(req.params.id).populate('user', 'fullName');
        if (!record) return res.status(404).json({ success: false, message: 'Record not found' });

        await Attendance.findByIdAndDelete(req.params.id);
        await logAction(
            req.admin.fullName,
            'admin',
            'Delete Attendance',
            'success',
            `Removed attendance log for ${record.user.fullName}`
        );

        res.status(200).json({ success: true, message: 'Attendance log deleted successfully ✅' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── SESSIONS MANAGEMENT ──────────────────────────────────────

exports.getSessions = async (req, res) => {
    try {
        const sessions = await AttendanceSession.find({})
            .populate('teacher', 'fullName email')
            .sort({ createdAt: -1 });

        // Add dynamically expired flags
        const sessionsList = sessions.map(s => {
            const isExpired = new Date() > s.endTime;
            return {
                ...s._doc,
                isExpired,
                status: s.isActive && !isExpired ? 'Active' : 'Ended'
            };
        });

        res.status(200).json({ success: true, sessions: sessionsList });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.endSession = async (req, res) => {
    try {
        const session = await AttendanceSession.findById(req.params.id);
        if (!session) return res.status(404).json({ success: false, message: 'Session not found' });

        session.isActive = false;
        await session.save();

        await logAction(req.admin.fullName, 'admin', 'Force End Session', 'success', `Force closed session for ${session.subject}`);
        res.status(200).json({ success: true, message: 'Session terminated successfully ✅' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.deleteSession = async (req, res) => {
    try {
        const session = await AttendanceSession.findById(req.params.id);
        if (!session) return res.status(404).json({ success: false, message: 'Session not found' });

        await AttendanceSession.findByIdAndDelete(req.params.id);
        // Clear related attendance records too
        await Attendance.deleteMany({ session: req.params.id });

        await logAction(req.admin.fullName, 'admin', 'Delete Session', 'success', `Deleted session registry for ${session.subject}`);
        res.status(200).json({ success: true, message: 'Session and related records deleted ✅' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── DEPARTMENT MANAGEMENT ────────────────────────────────────

exports.getDepartments = async (req, res) => {
    try {
        const depts = await Department.find({}).sort({ name: 1 });
        res.status(200).json({ success: true, departments: depts });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.addDepartment = async (req, res) => {
    try {
        const { name, code } = req.body;
        const exists = await Department.findOne({ $or: [{ name }, { code }] });
        if (exists) return res.status(400).json({ success: false, message: 'Department already exists' });

        const dept = await Department.create({ name, code });
        await logAction(req.admin.fullName, 'admin', 'Create Department', 'success', `Created division ${name}`);

        res.status(201).json({ success: true, department: dept });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.updateDepartment = async (req, res) => {
    try {
        const { name, code } = req.body;
        const dept = await Department.findById(req.params.id);
        if (!dept) return res.status(404).json({ success: false, message: 'Department not found' });

        if (name) dept.name = name;
        if (code) dept.code = code;
        await dept.save();

        await logAction(req.admin.fullName, 'admin', 'Update Department', 'success', `Updated department ${dept.code}`);
        res.status(200).json({ success: true, department: dept });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.deleteDepartment = async (req, res) => {
    try {
        const dept = await Department.findById(req.params.id);
        if (!dept) return res.status(404).json({ success: false, message: 'Department not found' });

        await Department.findByIdAndDelete(req.params.id);
        await logAction(req.admin.fullName, 'admin', 'Delete Department', 'success', `Removed department ${dept.name}`);

        res.status(200).json({ success: true, message: 'Department deleted successfully ✅' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── SUBJECT MANAGEMENT ───────────────────────────────────────

exports.getSubjects = async (req, res) => {
    try {
        const subjects = await Subject.find({})
            .populate('department', 'name code')
            .populate('teacher', 'fullName email')
            .sort({ code: 1 });

        res.status(200).json({ success: true, subjects });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.addSubject = async (req, res) => {
    try {
        const { name, code, department, semester, teacher } = req.body;
        const exists = await Subject.findOne({ code });
        if (exists) return res.status(400).json({ success: false, message: 'Subject already exists' });

        const sub = await Subject.create({
            name,
            code,
            department,
            semester,
            teacher: teacher || null
        });

        await logAction(req.admin.fullName, 'admin', 'Create Subject', 'success', `Created subject ${name}`);
        res.status(201).json({ success: true, subject: sub });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.updateSubject = async (req, res) => {
    try {
        const { name, code, department, semester, teacher } = req.body;
        const sub = await Subject.findById(req.params.id);
        if (!sub) return res.status(404).json({ success: false, message: 'Subject not found' });

        if (name) sub.name = name;
        if (code) sub.code = code;
        if (department) sub.department = department;
        if (semester) sub.semester = semester;
        sub.teacher = teacher || null;

        await sub.save();
        await logAction(req.admin.fullName, 'admin', 'Update Subject', 'success', `Updated subject ${sub.code}`);

        res.status(200).json({ success: true, subject: sub });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.deleteSubject = async (req, res) => {
    try {
        const sub = await Subject.findById(req.params.id);
        if (!sub) return res.status(404).json({ success: false, message: 'Subject not found' });

        await Subject.findByIdAndDelete(req.params.id);
        await logAction(req.admin.fullName, 'admin', 'Delete Subject', 'success', `Removed subject ${sub.name}`);

        res.status(200).json({ success: true, message: 'Subject deleted successfully ✅' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── ANNOUNCEMENTS / NOTIFICATIONS ────────────────────────────

exports.sendAnnouncement = async (req, res) => {
    try {
        const { target, department, semester, type, title, message } = req.body;

        // Query recipients
        const query = {};
        if (target === 'students') query.role = 'student';
        else if (target === 'teachers') query.role = 'teacher';
        
        if (department) query.department = department;
        if (semester) query.semester = semester;

        const recipients = await User.find(query).select('fullName email');
        if (recipients.length === 0) {
            return res.status(400).json({ success: false, message: 'No recipients matched the criteria.' });
        }

        const emailPromises = recipients.map(user => {
            const htmlMessage = `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; background: #fafafa;">
                    <h2 style="color: #4F46E5; margin-bottom: 20px;">📢 ${title}</h2>
                    <p style="font-size: 15px; color: #334155; line-height: 1.6;">Hello ${user.fullName},</p>
                    <div style="background: #ffffff; padding: 16px; border-left: 4px solid #4F46E5; border-radius: 4px; margin: 20px 0;">
                        <p style="font-size: 15px; color: #1e293b; line-height: 1.6; margin: 0;">${message}</p>
                    </div>
                    <p style="font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 15px; margin-top: 25px;">
                        This is an administrative announcement sent from SmartAI Attendance System. Please do not reply directly to this email.
                    </p>
                </div>
            `;
            return sendEmail({
                email: user.email,
                subject: `[SmartAI] ${title} (${type})`,
                html: htmlMessage
            }).catch(e => console.error(`Email send failed to ${user.email}:`, e.message));
        });

        await Promise.all(emailPromises);
        await logAction(
            req.admin.fullName,
            'admin',
            'Post Announcement',
            'success',
            `Dispatched "${title}" to ${recipients.length} users`
        );

        res.status(200).json({ success: true, message: `Announcement sent successfully to ${recipients.length} recipients! 🚀` });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── AUDIT LOGS ────────────────────────────────────────────────

exports.getAuditLogs = async (req, res) => {
    try {
        const logs = await AuditLog.find({}).sort({ createdAt: -1 });
        res.status(200).json({ success: true, logs });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── SYSTEM CONFIGURATION SETTINGS ─────────────────────────────

exports.getSystemSettings = async (req, res) => {
    try {
        const settings = await getSettings();
        res.status(200).json({ success: true, settings });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.updateSystemSettings = async (req, res) => {
    try {
        const { defaultGeofenceRadius, faceMatchThreshold, attendanceSessionDuration, jwtExpiry, emailService, emailUsername, emailPassword } = req.body;
        const settings = await getSettings();

        if (defaultGeofenceRadius !== undefined) settings.defaultGeofenceRadius = defaultGeofenceRadius;
        if (faceMatchThreshold !== undefined) settings.faceMatchThreshold = faceMatchThreshold;
        if (attendanceSessionDuration !== undefined) settings.attendanceSessionDuration = attendanceSessionDuration;
        if (jwtExpiry !== undefined) settings.jwtExpiry = jwtExpiry;
        if (emailService !== undefined) settings.emailService = emailService;
        if (emailUsername !== undefined) settings.emailUsername = emailUsername;
        if (emailPassword !== undefined) settings.emailPassword = emailPassword;

        await settings.save();
        await logAction(req.admin.fullName, 'admin', 'Update Settings', 'success', 'Changed system configurations');

        res.status(200).json({ success: true, message: 'Settings saved successfully ✅', settings });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};
