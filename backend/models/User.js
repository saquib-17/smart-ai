const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
    fullName: {
        type: String,
        required: true
    },
    studentId: {
        type: String,
        unique: true,
        upercase: true,
        sparse: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        match: [
            /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
            'Please add a valid email'
        ]
    },
    password: {
        type: String,
        required: true
    },
    role: {
        type: String,
        enum: ['student', 'teacher', 'admin'],
        required: true
    },
    isVerified: {
        type: Boolean,
        default: true
    },
    isActive: {
        type: Boolean,
        default: true
    },
    // Add face embedding data for later use
    faceData: {
        type: [Number], // array of numbers representing 128-d face descriptor
        default: []
    },
    // Extended profile info
    phone: { type: String, default: '' },
    department: { type: String, default: '' },
    semester: { type: String, default: '' },
    profileImage: { type: String, default: '' } // Base64 or URL
}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);
