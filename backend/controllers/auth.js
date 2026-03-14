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

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Create verification token (random 20 char hex string)
        const verificationToken = crypto.randomBytes(20).toString('hex');
        const verificationTokenExpire = Date.now() + 24 * 60 * 60 * 1000; // 24 hours

        user = await User.create({
            fullName,
            email,
            password: hashedPassword,
            role,
            verificationToken,
            verificationTokenExpire
        });

        // Create verify URL
        // Example: http://localhost:5000/api/auth/verify/1234abcd
        const protocol = req.protocol;
        const host = req.get('host');
        const verifyUrl = `${protocol}://${host}/api/auth/verify/${verificationToken}`;

        const message = `
            <h2>Welcome to SmartAI Attendance System!</h2>
            <p>You or someone else has registered an account with this email. To complete the registration and verify your account, please click the link below:</p>
            <a href="${verifyUrl}" style="display:inline-block; padding:10px 20px; color:#fff; background-color:#4F46E5; border-radius:5px; text-decoration:none;">Verify Email</a>
            <p>The link will expire in 24 hours.</p>
        `;

        try {
            await sendEmail({
                email: user.email,
                subject: 'SmartAI Registration - Verify Email',
                html: message
            });

            res.status(200).json({ success: true, message: 'Email sent. Please check your inbox to verify your account.' });
        } catch (err) {
            console.error(err);
            user.verificationToken = undefined;
            user.verificationTokenExpire = undefined;
            await user.save({ validateBeforeSave: false });

            return res.status(500).json({ success: false, message: 'Email could not be sent' });
        }

    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Verify Email
// @route   GET /api/auth/verify/:token
// @access  Public
exports.verifyEmail = async (req, res) => {
    try {
        const verificationToken = req.params.token;

        const user = await User.findOne({
            verificationToken,
            verificationTokenExpire: { $gt: Date.now() }
        });

        if (!user) {
            return res.status(400).json({ success: false, message: 'Invalid or expired verification token' });
        }

        user.isVerified = true;
        user.verificationToken = undefined;
        user.verificationTokenExpire = undefined;
        await user.save();

        res.status(200).send(`
            <html>
                <body style="font-family: Arial, sans-serif; text-align: center; margin-top: 50px;">
                    <h1 style="color: #10B981;">Email Verified Successfully! ✅</h1>
                    <p>Your SmartAI account is now fully active.</p>
                    <p>You can close this window and log in to the application.</p>
                    <a href="http://localhost:5500/login.html" style="display:inline-block; margin-top:20px; padding:10px 20px; color:#fff; background-color:#4F46E5; border-radius:5px; text-decoration:none;">Go to Login</a>
                </body>
            </html>
        `);
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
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

        // Check if verified
        if (!user.isVerified) {
            return res.status(401).json({ success: false, message: 'Please verify your email address before logging in. Check your inbox.' });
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
