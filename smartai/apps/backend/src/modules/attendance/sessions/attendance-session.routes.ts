import { Router } from 'express';
import { attendanceSessionController } from './attendance-session.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../middleware/validate';
import {
  createAttendanceSessionSchema,
  updateAttendanceSessionSchema,
  attendanceSessionQuerySchema,
} from './attendance-session.validation';

const router = Router();

// Base middleware for all attendance session routes
router.use(authenticate, requireInstitutionMembership);

// Read endpoints
router.get(
  '/',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_SESSION_CREATE', 'ATTENDANCE_READ_OWN'),
  validateQuery(attendanceSessionQuerySchema),
  attendanceSessionController.list
);

router.get(
  '/offering/:subjectOfferingId',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_SESSION_CREATE', 'ATTENDANCE_READ_OWN'),
  attendanceSessionController.getBySubjectOffering
);

router.get(
  '/teacher/:teacherId',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_SESSION_CREATE', 'ATTENDANCE_READ_OWN'),
  attendanceSessionController.getByTeacher
);

router.get(
  '/:id',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_SESSION_CREATE', 'ATTENDANCE_READ_OWN'),
  attendanceSessionController.getById
);

// Mutation endpoints
router.post(
  '/',
  requirePermission('ATTENDANCE_SESSION_CREATE'),
  validateBody(createAttendanceSessionSchema),
  attendanceSessionController.create
);

router.patch(
  '/:id',
  requirePermission('ATTENDANCE_SESSION_CREATE'),
  validateBody(updateAttendanceSessionSchema),
  attendanceSessionController.update
);

router.post(
  '/:id/start',
  requirePermission('ATTENDANCE_SESSION_CREATE'),
  attendanceSessionController.start
);

router.post(
  '/:id/close',
  requirePermission('ATTENDANCE_SESSION_CREATE'),
  attendanceSessionController.close
);

router.post(
  '/:id/cancel',
  requirePermission('ATTENDANCE_SESSION_CREATE'),
  attendanceSessionController.cancel
);

router.delete(
  '/:id',
  requirePermission('ATTENDANCE_SESSION_CREATE'),
  attendanceSessionController.delete
);

export const attendanceSessionRoutes = router;
