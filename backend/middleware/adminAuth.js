const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');

// Middleware to protect admin routes
const protectAdmin = async (req, res, next) => {
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        token = req.headers.authorization.split(' ')[1];
    }
    
    if (!token) {
        return res.status(401).json({ success: false, message: 'Not authorized, no token' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Verify role in token is admin
        if (decoded.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied: not an administrator' });
        }

        const admin = await Admin.findById(decoded.user.id).select('-password');
        if (!admin) {
            return res.status(401).json({ success: false, message: 'Admin user not found' });
        }

        req.user = admin;
        req.admin = admin;
        next();
    } catch (err) {
        return res.status(401).json({ success: false, message: 'Token invalid' });
    }
};

module.exports = { protectAdmin };
