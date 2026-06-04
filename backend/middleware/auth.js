const jwt = require('jsonwebtoken');
const User = require('../models/User');
const axios = require('axios');
const logAction = require('../utils/logger');

const PYTHON_SERVICE_URL = 'http://localhost:8000';

// Middleware to protect routes
const protect = async (req, res, next) => {
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        token = req.headers.authorization.split(' ')[1];
    }
    if (!token) return res.status(401).json({ success: false, message: 'Not authorized' });
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = await User.findById(decoded.user.id);
        next();
    } catch (err) {
        return res.status(401).json({ success: false, message: 'Token invalid' });
    }
};

// @desc  Save face embedding for logged-in student
// @route POST /api/auth/enroll-face
// @access Private
const enrollFace = async (req, res) => {
    try {
        const { image } = req.body;
        if (!image) {
            return res.status(400).json({ success: false, message: 'Image data is required.' });
        }

        // Forward to Python service
        try {
            const pythonRes = await axios.post(`${PYTHON_SERVICE_URL}/register`, { image });
            if (pythonRes.data.success) {
                const faceData = pythonRes.data.encoding;
                await User.findByIdAndUpdate(req.user._id, { faceData });
                await logAction(req.user.fullName, 'student', 'Face Enroll', 'success', 'Enrolled face via AI Engine');
                return res.status(200).json({ success: true, message: 'Face enrolled successfully via AI Engine.' });
            } else {
                return res.status(400).json({ success: false, message: 'AI Engine failed to process face.' });
            }
        } catch (err) {
            console.error('Python Service Error:', err.response ? err.response.data : err.message);
            const errMsg = err.response && err.response.data && err.response.data.detail
                ? err.response.data.detail
                : 'AI Engine is offline or processing failed.';
            return res.status(500).json({ success: false, message: errMsg });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc  Authorize specified roles
const authorize = (...roles) => {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: `User role ${req.user ? req.user.role : 'none'} is not authorized to access this route`
            });
        }
        next();
    };
};

module.exports = { protect, enrollFace, authorize };
