const mongoose = require('mongoose');

const AttendanceSessionSchema = new mongoose.Schema({
    teacher: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    subject: {
        type: String,
        required: true
    },
    location: {
        lat: {
            type: Number,
            required: true
        },
        lng: {
            type: Number,
            required: true
        }
    },
    radius: {
        type: Number,
        default: 100 // in meters
    },
    startTime: {
        type: Date,
        default: Date.now
    },
    endTime: {
        type: Date,
        required: true
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, { timestamps: true });

// Auto-expire session if endTime is passed
AttendanceSessionSchema.virtual('isExpired').get(function() {
    return new Date() > this.endTime;
});

module.exports = mongoose.model('AttendanceSession', AttendanceSessionSchema);
