const mongoose = require('mongoose');

const AuditLogSchema = new mongoose.Schema({
    user: {
        type: String,
        required: true
    },
    role: {
        type: String,
        required: true
    },
    action: {
        type: String,
        required: true
    },
    status: {
        type: String,
        required: true
    },
    details: {
        type: String,
        default: ''
    }
}, { timestamps: true });

module.exports = mongoose.model('AuditLog', AuditLogSchema);
