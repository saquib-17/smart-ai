import { Router } from 'express';
import { attendanceAnalyticsController } from './attendance-analytics.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateQuery } from '../../../middleware/validate';
import { dateRangeAnalyticsQuerySchema } from './attendance-analytics.validation';

const router = Router();

router.use(authenticate, requireInstitutionMembership);

router.get(
  '/student/:studentId/overall',
  requirePermission('REPORT_VIEW_ANALYTICS', 'ATTENDANCE_READ_ALL', 'ATTENDANCE_READ_OWN'),
  attendanceAnalyticsController.getStudentOverall
);

router.get(
  '/student/:studentId/subjects',
  requirePermission('REPORT_VIEW_ANALYTICS', 'ATTENDANCE_READ_ALL', 'ATTENDANCE_READ_OWN'),
  attendanceAnalyticsController.getStudentSubjects
);

router.get(
  '/class/:classSectionId',
  requirePermission('REPORT_VIEW_ANALYTICS', 'REPORT_GENERATE', 'ATTENDANCE_READ_ALL'),
  attendanceAnalyticsController.getClassSummary
);

router.get(
  '/offering/:subjectOfferingId',
  requirePermission('REPORT_VIEW_ANALYTICS', 'REPORT_GENERATE', 'ATTENDANCE_READ_ALL'),
  attendanceAnalyticsController.getOfferingSummary
);

router.get(
  '/date-range',
  requirePermission('REPORT_VIEW_ANALYTICS', 'REPORT_GENERATE', 'ATTENDANCE_READ_ALL'),
  validateQuery(dateRangeAnalyticsQuerySchema),
  attendanceAnalyticsController.getDateRangeReport
);

export const attendanceAnalyticsRoutes = router;
