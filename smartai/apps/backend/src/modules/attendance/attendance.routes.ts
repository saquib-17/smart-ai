import { Router } from 'express';
import { attendanceSessionRoutes } from './sessions/attendance-session.routes';
import { attendanceRecordRoutes } from './records/attendance-record.routes';
import { attendanceAnalyticsRoutes } from './analytics/attendance-analytics.routes';
import { qrChallengeRoutes } from './verification/qr/qr-challenge.routes';
import { geofenceRoutes } from './verification/gps/geofence.routes';
import { verificationAttemptRoutes } from './verification/attempts/verification-attempt.routes';

const router = Router();

router.use('/attendance-sessions', attendanceSessionRoutes);
router.use('/attendance-records', attendanceRecordRoutes);
router.use('/attendance-analytics', attendanceAnalyticsRoutes);
router.use('/qr-challenges', qrChallengeRoutes);
router.use('/verification', geofenceRoutes);
router.use('/verification-attempts', verificationAttemptRoutes);

export const attendanceRoutes = router;
