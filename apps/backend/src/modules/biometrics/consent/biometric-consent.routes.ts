import { Router } from 'express';
import { biometricConsentController } from './biometric-consent.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership } from '../../../middleware/authorize';
import { validateBody } from '../../../middleware/validate';
import { grantConsentSchema, withdrawConsentSchema } from './biometric-consent.validation';

const router = Router();

// All biometric consent routes require authentication & institution context
router.use(authenticate);
router.use(requireInstitutionMembership);

router.post(
  '/consent',
  validateBody(grantConsentSchema),
  biometricConsentController.grant.bind(biometricConsentController)
);

router.post(
  '/consent/withdraw',
  validateBody(withdrawConsentSchema),
  biometricConsentController.withdraw.bind(biometricConsentController)
);

router.get(
  '/consent',
  biometricConsentController.getStatus.bind(biometricConsentController)
);

router.get(
  '/consent/history',
  biometricConsentController.getHistory.bind(biometricConsentController)
);

export const biometricConsentRoutes = router;
