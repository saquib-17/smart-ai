import { Router } from 'express';
import { attendanceRecordController } from './attendance-record.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../middleware/validate';
import {
  markAttendanceSchema,
  markManualAttendanceSchema,
  attendanceRecordQuerySchema,
} from './attendance-record.validation';

const router = Router();

// Base middleware for all attendance record routes
router.use(authenticate, requireInstitutionMembership);

// Attendance marking routes
router.post(
  '/mark',
  requirePermission('ATTENDANCE_RECORD_SUBMIT', 'ATTENDANCE_MANUAL_OVERRIDE'),
  validateBody(markAttendanceSchema),
  attendanceRecordController.mark
);

router.post(
  '/manual',
  requirePermission('ATTENDANCE_MANUAL_OVERRIDE'),
  validateBody(markManualAttendanceSchema),
  attendanceRecordController.markManual
);

// Read endpoints
router.get(
  '/',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_MANUAL_OVERRIDE'),
  validateQuery(attendanceRecordQuerySchema),
  attendanceRecordController.list
);

router.get(
  '/session/:sessionId',
  requirePermission(
    'ATTENDANCE_READ_ALL',
    'ATTENDANCE_SESSION_CREATE',
    'ATTENDANCE_MANUAL_OVERRIDE'
  ),
  attendanceRecordController.getBySession
);

router.get(
  '/student/:studentId',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_READ_OWN'),
  attendanceRecordController.getStudentHistory
);

router.get(
  '/offering/:subjectOfferingId',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_SESSION_CREATE'),
  attendanceRecordController.getByOffering
);

router.get(
  '/section/:classSectionId',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_SESSION_CREATE'),
  attendanceRecordController.getBySection
);

router.get(
  '/:id',
  requirePermission(
    'ATTENDANCE_READ_ALL',
    'ATTENDANCE_READ_OWN',
    'ATTENDANCE_MANUAL_OVERRIDE'
  ),
  attendanceRecordController.getById
);

export const attendanceRecordRoutes = router;
