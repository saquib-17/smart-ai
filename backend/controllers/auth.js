const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const sendEmail = require('../utils/sendEmail');

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
exports.register = async (req, res) => {
    try {
        const { fullName, email, password, role } = req.body;

        // Check if user exists
        let user = await User.findOne({ email });
        if (user) {
            return res.status(400).json({ success: false, message: 'User already exists' });
        }

        // Prevent admin registration from this endpoint
        if (role === 'admin') {
            return res.status(401).json({ success: false, message: 'Admin registration is not allowed here.' });
        }

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        user = await User.create({
            fullName,
            email,
            password: hashedPassword,
            role,
            isVerified: true
        });


        // Send Welcome Email
        const message = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                <h2 style="color: #4F46E5; margin-bottom: 20px;">Welcome to SmartAI! 🚀</h2>
                <p style="font-size: 16px; color: #1e293b; line-height: 1.6;">Hello <strong>${fullName}</strong>,</p>
                <p style="font-size: 16px; color: #1e293b; line-height: 1.6;">Your account has been successfully created. You can now log in and start using the SmartAI Attendance System.</p>
                <div style="margin: 30px 0;">
                    <a href="http://localhost:5500/login.html" style="background-color: #4F46E5; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">Log In to Dashboard</a>
                </div>
                <p style="font-size: 14px; color: #64748b; border-top: 1px solid #f1f5f9; padding-top: 20px;">If you didn't create this account, please ignore this email.</p>
            </div>
        `;

        try {
            await sendEmail({
                email: user.email,
                subject: 'Welcome to SmartAI - Account Created',
                html: message
            });

            res.status(200).json({ success: true, message: 'Account created successfully! You can now log in.' });
        } catch (err) {
            console.error('Email send error:', err);
            // Still respond with success as the account is created
            res.status(200).json({ success: true, message: 'Account created successfully, but welcome email could not be sent.' });
        }

    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Verify Email (Deprecated/Removed)
exports.verifyEmail = async (req, res) => {
    res.status(404).json({ success: false, message: 'Email verification is no longer required.' });
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
exports.login = async (req, res) => {
    try {
        const { email, password, role } = req.body;

        // Check if user exists
        const user = await User.findOne({ email }).select('+password');
        if (!user) {
            return res.status(401).json({ success: false, message: 'Invalid credentials' });
        }

        // Check if role matches
        if (user.role !== role) {
            return res.status(400).json({ success: false, message: 'Invalid role selected for this account' });
        }

        // Verify password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ success: false, message: 'Invalid credentials' });
        }

        // Create token
        const payload = {
            user: {
                id: user.id,
                role: user.role
            }
        };

        const token = jwt.sign(payload, process.env.JWT_SECRET, {
            expiresIn: process.env.JWT_EXPIRE
        });

        res.status(200).json({
            success: true,
            token,
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};
