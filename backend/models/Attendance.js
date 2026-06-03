const mongoose = require('mongoose');

const AttendanceSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    studentId: {
        type: String
    },
    studentName: {
        type: String
    },
    subject: {
        type: String,
        required: true
    },
    status: {
        type: String,
        enum: ['Present', 'Absent'],
        default: 'Present'
    },
    method: {
        type: String, // e.g., "Face + GPS", "Manual"
        default: 'Face + GPS'
    },
    location: {
        lat: Number,
        lng: Number
    },
    confidenceScore: {
        type: Number // AI confidence (inverse of distance)
    },
    session: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AttendanceSession'
    }
}, { timestamps: true });

module.exports = mongoose.model('Attendance', AttendanceSchema);
