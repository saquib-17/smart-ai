const jwt = require('jsonwebtoken');
const User = require('../models/User');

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
        const { faceData } = req.body;
        if (!faceData || !Array.isArray(faceData) || faceData.length !== 128) {
            return res.status(400).json({ success: false, message: 'Invalid face data. Must be 128-element array.' });
        }
        await User.findByIdAndUpdate(req.user._id, { faceData });
        res.status(200).json({ success: true, message: 'Face enrolled successfully.' });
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
