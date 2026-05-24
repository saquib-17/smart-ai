const express = require('express');
const { markAttendance, validateLocation, extractEmbedding } = require('../controllers/attendance');
const { protect } = require('../middleware/auth');

const router = express.Router();

// All attendance routes are protected
router.post('/mark', protect, markAttendance);
router.post('/validate-location', protect, validateLocation);
router.post('/extract-embedding', protect, extractEmbedding);

module.exports = router;
