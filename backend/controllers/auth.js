const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const sendEmail = require('../utils/sendEmail');
const logAction = require('../utils/logger');
const Otp = require('../models/Otp');
const Admin = require('../models/Admin');

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
exports.register = async (req, res) => {
    try {
        const { fullName, email, password, role, studentId } = req.body;
        const normalizedStudentId = studentId?.trim().toUpperCase();

        if (role === 'student' && !studentId) {
            return res.status(400).json({ success: false, message: 'Student ID is required for students' });
        }

        // Check if user exists
        let user = await User.findOne({ email });
        if (user) {
            return res.status(400).json({ success: false, message: 'User already exists with this email' });
        }

        if (role === 'student') {
            const existingStudentId = await User.findOne({ studentId: normalizedStudentId });
            if (existingStudentId) {
                return res.status(400).json({ success: false, message: 'Student ID already exists' });
            }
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
            studentId: role === 'student' ? normalizedStudentId : undefined,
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
        const { email, password, role, studentId } = req.body;

        const normalizedStudentId = studentId?.trim().toUpperCase();

        if (role === 'student' && !studentId) {
            return res.status(400).json({ success: false, message: 'Student ID is required for students' });
        }

        // Check if user exists
        const user = await User.findOne({ email }).select('+password');
        if (!user) {
            await logAction(email, 'unknown', 'Login', 'failed', 'Invalid credentials: User not found');
            return res.status(401).json({ success: false, message: 'Invalid credentials' });
        }

        if (role === 'student' && user.studentId !== normalizedStudentId) {
            await logAction(user.fullName || email, user.role || 'unknown', 'Login', 'failed', 'Invalid credentials: Student ID mismatch');
            return res.status(401).json({ success: false, message: 'Invalid credentials' });
        }

        // Check if role matches
        if (user.role !== role) {
            await logAction(user.fullName, role, 'Login', 'failed', 'Invalid role selected for this account');
            return res.status(400).json({ success: false, message: 'Invalid role selected for this account' });
        }

        // Check if account is active
        if (user.isActive === false) {
            await logAction(user.fullName, user.role, 'Login', 'failed', 'Account is deactivated');
            return res.status(403).json({ success: false, message: 'Your account has been deactivated. Please contact administration.' });
        }

        // Verify password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            await logAction(user.fullName, user.role, 'Login', 'failed', 'Invalid credentials: Password mismatch');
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

        await logAction(user.fullName, user.role, 'Login', 'success', 'Successfully logged in');

        res.status(200).json({
            success: true,
            token,
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                role: user.role,
                studentId: user.studentId
            }
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Forgot Password - generate OTP
// @route   POST /api/auth/forgot-password
// @access  Public
exports.forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;

        // Verify email exists in User or Admin collection
        const user = await User.findOne({ email }) || await Admin.findOne({ email });
        if (!user) {
            return res.status(404).json({ success: false, message: 'No account found with this email address' });
        }

        // Generate 6-digit OTP
        const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        // Upsert OTP document (replaces any previous OTP for this email)
        await Otp.findOneAndUpdate(
            { email },
            { otp: otpCode, expiresAt, used: false },
            { upsert: true, new: true }
        );

        // Send OTP email
        const html = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                <h2 style="color: #4F46E5; margin-bottom: 20px;">Password Reset OTP 🔐</h2>
                <p style="font-size: 16px; color: #1e293b; line-height: 1.6;">Hello <strong>${user.fullName || 'User'}</strong>,</p>
                <p style="font-size: 16px; color: #1e293b; line-height: 1.6;">You requested a password reset. Use the OTP below to verify your identity:</p>
                <div style="margin: 30px 0; text-align: center;">
                    <span style="display: inline-block; background: linear-gradient(135deg, #4F46E5, #7C3AED); color: white; padding: 16px 40px; border-radius: 12px; font-size: 28px; font-weight: bold; letter-spacing: 8px;">${otpCode}</span>
                </div>
                <p style="font-size: 14px; color: #EF4444; font-weight: 500;">⏱ This OTP expires in 5 minutes.</p>
                <p style="font-size: 14px; color: #64748b; border-top: 1px solid #f1f5f9; padding-top: 20px;">If you didn't request this, please ignore this email. Your password will remain unchanged.</p>
                <p style="font-size: 13px; color: #94a3b8;">— SmartAI Team</p>
            </div>
        `;

        await sendEmail({ email, subject: 'SmartAI - Password Reset OTP', html });

        res.status(200).json({ success: true, message: 'OTP has been sent to your email address' });
    } catch (err) {
        console.error('Forgot password error:', err);
        res.status(500).json({ success: false, message: 'Server error. Please try again later.' });
    }
};

// @desc    Verify OTP
// @route   POST /api/auth/verify-otp
// @access  Public
exports.verifyOtp = async (req, res) => {
    try {
        const { email, otp } = req.body;

        const record = await Otp.findOne({ email, otp, used: false });
        if (!record) {
            return res.status(400).json({ success: false, message: 'Invalid OTP. Please check and try again.' });
        }
        if (record.expiresAt < new Date()) {
            return res.status(400).json({ success: false, message: 'OTP has expired. Please request a new one.' });
        }

        // OTP is valid
        res.status(200).json({ success: true, message: 'OTP verified successfully' });
    } catch (err) {
        console.error('Verify OTP error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Reset Password
// @route   POST /api/auth/reset-password
// @access  Public
exports.resetPassword = async (req, res) => {
    try {
        const { email, otp, newPassword } = req.body;

        // Validate OTP again
        const record = await Otp.findOne({ email, otp, used: false });
        if (!record) {
            return res.status(400).json({ success: false, message: 'Invalid or already used OTP' });
        }
        if (record.expiresAt < new Date()) {
            return res.status(400).json({ success: false, message: 'OTP has expired. Please request a new one.' });
        }

        // Find user in User or Admin collection
        const user = await User.findOne({ email }) || await Admin.findOne({ email });
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Hash new password
        const salt = await bcrypt.genSalt(10);
        const hashed = await bcrypt.hash(newPassword, salt);
        user.password = hashed;
        await user.save();

        // Mark OTP as used (one-time use)
        record.used = true;
        await record.save();

        res.status(200).json({ success: true, message: 'Password has been reset successfully! You can now log in.' });
    } catch (err) {
        console.error('Reset password error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};
