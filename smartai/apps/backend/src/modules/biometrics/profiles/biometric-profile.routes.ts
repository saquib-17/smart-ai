import { Router } from 'express';
import { biometricProfileController } from './biometric-profile.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership } from '../../../middleware/authorize';
import { validateBody } from '../../../middleware/validate';
import { enrollBiometricProfileSchema } from './biometric-profile.validation';

const router = Router();

router.use(authenticate);
router.use(requireInstitutionMembership);

router.post(
  '/enroll',
  validateBody(enrollBiometricProfileSchema),
  biometricProfileController.enroll.bind(biometricProfileController)
);

router.get(
  '/profile',
  biometricProfileController.getProfile.bind(biometricProfileController)
);

router.delete(
  '/profile',
  biometricProfileController.deleteProfile.bind(biometricProfileController)
);

export const biometricProfileRoutes = router;
