const mongoose = require('mongoose');

const SystemSettingsSchema = new mongoose.Schema({
    key: {
        type: String,
        default: 'main_settings',
        unique: true
    },
    defaultGeofenceRadius: {
        type: Number,
        default: 35
    },
    faceMatchThreshold: {
        type: Number,
        default: 0.6
    },
    attendanceSessionDuration: {
        type: Number,
        default: 45
    },
    jwtExpiry: {
        type: String,
        default: '24h'
    },
    emailService: {
        type: String,
        default: 'gmail'
    },
    emailUsername: {
        type: String,
        default: 'admin@smartai.com'
    },
    emailPassword: {
        type: String,
        default: ''
    }
}, { timestamps: true });

module.exports = mongoose.model('SystemSettings', SystemSettingsSchema);
