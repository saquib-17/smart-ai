import { Router } from 'express';
import { qrChallengeController } from './qr-challenge.controller';
import { authenticate } from '../../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../../middleware/validate';
import {
  generateQrChallengeSchema,
  validateQrChallengeSchema,
  revokeQrChallengeSchema,
  qrChallengeQuerySchema,
} from './qr-challenge.validation';
import { qrGenerationRateLimiter, verificationRateLimiter } from '../rate-limiter/verification-rate-limiter';

const router = Router();

router.use(authenticate);
router.use(requireInstitutionMembership);

router.post(
  '/generate',
  requirePermission('ATTENDANCE_SESSION_CREATE', 'ATTENDANCE_RECORD_VERIFY'),
  qrGenerationRateLimiter.middleware((req) => `qr_gen_${req.institutionId}_${req.body.attendanceSessionId}`),
  validateBody(generateQrChallengeSchema),
  qrChallengeController.generate
);

router.post(
  '/validate',
  requirePermission('ATTENDANCE_RECORD_SUBMIT', 'ATTENDANCE_RECORD_VERIFY'),
  verificationRateLimiter.middleware((req) => `qr_val_${req.institutionId}_${req.context?.membershipId || req.ip}`),
  validateBody(validateQrChallengeSchema),
  qrChallengeController.validate
);

router.post(
  '/:id/revoke',
  requirePermission('ATTENDANCE_SESSION_CREATE', 'ATTENDANCE_RECORD_VERIFY'),
  validateBody(revokeQrChallengeSchema),
  qrChallengeController.revoke
);

router.get(
  '/session/:sessionId',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_SESSION_CREATE'),
  validateQuery(qrChallengeQuerySchema),
  qrChallengeController.listBySession
);

router.get(
  '/:id',
  requirePermission('ATTENDANCE_READ_ALL', 'ATTENDANCE_SESSION_CREATE'),
  qrChallengeController.getById
);

export const qrChallengeRoutes = router;
