const AuditLog = require('../models/AuditLog');

/**
 * Logs an action in the system's AuditLog collection.
 * @param {string} user - Identifier of the actor (Name/Email)
 * @param {string} role - System role (admin, teacher, student)
 * @param {string} action - Action performed
 * @param {string} status - Result status (success, failed)
 * @param {string} details - Additional contextual details
 */
const logAction = async (user, role, action, status, details = '') => {
    try {
        await AuditLog.create({
            user: user || 'System / Anonymous',
            role: role || 'anonymous',
            action,
            status,
            details
        });
    } catch (err) {
        console.error('Audit log creation failed:', err);
    }
};

module.exports = logAction;
