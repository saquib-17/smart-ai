const Attendance = require('../models/Attendance');
const AttendanceSession = require('../models/AttendanceSession');
const User = require('../models/User');
const axios = require('axios');
const logAction = require('../utils/logger');

const PYTHON_SERVICE_URL = 'http://localhost:8000';

// Helper: Haversine distance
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

// @desc    Mark attendance for a session
// @route   POST /api/attendance/mark
// @access  Private (Student)
exports.markAttendance = async (req, res) => {
    try {
        const { sessionId, latitude, longitude, image, method } = req.body;

        // 1. Validate Input
        if (!sessionId || !latitude || !longitude || !image) {
            return res.status(400).json({ success: false, message: 'Missing sessionId, location, or image data' });
        }

        // 2. Step 1: Check active class
        const session = await AttendanceSession.findById(sessionId);
        if (!session) {
            return res.status(404).json({ success: false, message: 'Class session not found' });
        }

        if (!session.isActive) {
            return res.status(400).json({ success: false, message: 'This class session is no longer active' });
        }

        // 3. Step 2: Check time (within startTime & endTime)
        const now = new Date();
        if (now < session.startTime || now > session.endTime) {
            return res.status(400).json({ success: false, message: 'Attendance window is closed' });
        }

        // 4. Step 3: Check location (geofencing)
        const distance = getDistance(latitude, longitude, session.latitude, session.longitude);
        const radius = session.radius || 35;
        const tolerance = 5; // 5 meters tolerance
        
        if (distance > (radius + tolerance)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Out of range: You must be closer to the classroom',
                distance: Math.round(distance)
            });
        }

        // 5. Step 4: Prevent duplicate attendance
        const existingAttendance = await Attendance.findOne({
            user: req.user._id,
            session: sessionId
        });

        if (existingAttendance) {
            return res.status(400).json({ success: false, message: 'You have already marked attendance for this session' });
        }

        // 6. Step 5: Face Verification via Python AI Engine
        const user = await User.findById(req.user._id);
        if (!user.faceData || user.faceData.length === 0) {
            return res.status(400).json({ success: false, message: 'Face data not found. Please enroll your face first.' });
        }

        let recognitionResult;
        try {
            const pythonRes = await axios.post(`${PYTHON_SERVICE_URL}/verify`, {
                image,
                stored_encoding: user.faceData
            });
            recognitionResult = pythonRes.data;
        } catch (err) {
            console.error('Python Verification Error:', err.response ? err.response.data : err.message);
            return res.status(500).json({ success: false, message: 'AI Engine failed or is offline.' });
        }

        if (!recognitionResult.match) {
            return res.status(401).json({ 
                success: false, 
                message: 'Face verification failed. Please try again.',
                confidence: recognitionResult.confidence 
            });
        }

        // 7. Step 6: Save attendance
        const attendance = await Attendance.create({
            user: req.user._id,
            studentId: user.studentId,
            studentName: user.fullName,
            subject: session.subject,
            session: sessionId,
            status: 'Present',
            method: method || 'Face + GPS',
            location: { lat: latitude, lng: longitude },
            confidenceScore: recognitionResult.confidence
        });

        await logAction(user.fullName, 'student', 'Mark Attendance', 'success', `Marked attendance for ${session.subject}`);

        res.status(201).json({
            success: true,
            message: 'Attendance marked successfully',
            data: {
                status: attendance.status,
                subject: attendance.subject,
                time: attendance.createdAt,
                locationVerified: true
            }
        });

    } catch (err) {
        console.error('Error in markAttendance:', err);
        res.status(500).json({ success: false, message: 'Server error marking attendance' });
    }
};

// @desc    Validate student location for attendance (Step 1)
// @route   POST /api/attendance/validate-location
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
        const radius = session.radius || 35;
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

// @desc    Extract face embedding from image
// @route   POST /api/attendance/extract-embedding
// @access  Private (Student)
exports.extractEmbedding = async (req, res) => {
    try {
        const { image } = req.body;
        if (!image) {
            return res.status(400).json({ success: false, message: 'Missing image data' });
        }

        const pythonRes = await axios.post(`${PYTHON_SERVICE_URL}/register`, {
            image
        });

        if (pythonRes.data && pythonRes.data.success) {
            return res.status(200).json({
                success: true,
                encoding: pythonRes.data.encoding
            });
        } else {
            return res.status(400).json({ success: false, message: 'Could not extract face embedding' });
        }
    } catch (err) {
        console.error('Embedding extraction error:', err.response ? err.response.data : err.message);
        return res.status(500).json({ success: false, message: 'AI Engine failed or is offline.' });
    }
};
