import { Router } from 'express';
import { verificationAttemptController } from './verification-attempt.controller';
import { authenticate } from '../../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../../middleware/authorize';
import { validateQuery } from '../../../../middleware/validate';
import { verificationAttemptQuerySchema } from './verification-attempt.validation';

const router = Router();

router.use(authenticate);
router.use(requireInstitutionMembership);

router.get(
  '/',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_READ_OWN'),
  validateQuery(verificationAttemptQuerySchema),
  verificationAttemptController.list
);

router.get(
  '/session/:sessionId',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_SESSION_CREATE'),
  validateQuery(verificationAttemptQuerySchema),
  verificationAttemptController.listBySession
);

router.get(
  '/student/:studentId',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_READ_OWN'),
  validateQuery(verificationAttemptQuerySchema),
  verificationAttemptController.listByStudent
);

router.get(
  '/:id',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_READ_OWN'),
  verificationAttemptController.getById
);

export const verificationAttemptRoutes = router;
