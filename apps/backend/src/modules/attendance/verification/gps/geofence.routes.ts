import { Router } from 'express';
import { geofenceController } from './geofence.controller';
import { authenticate } from '../../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../../middleware/authorize';
import { validateBody } from '../../../../middleware/validate';
import { verifyGpsSchema } from './geofence.validation';
import { verificationRateLimiter } from '../rate-limiter/verification-rate-limiter';

const router = Router();

router.use(authenticate);
router.use(requireInstitutionMembership);

router.post(
  '/verify-gps',
  requirePermission('ATTENDANCE_RECORD_SUBMIT', 'ATTENDANCE_RECORD_VERIFY'),
  verificationRateLimiter.middleware((req) => `gps_val_${req.institutionId}_${req.context?.membershipId || req.ip}`),
  validateBody(verifyGpsSchema),
  geofenceController.verifyGps
);

export const geofenceRoutes = router;
