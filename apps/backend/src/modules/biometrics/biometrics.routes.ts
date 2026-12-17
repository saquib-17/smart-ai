import { Router } from 'express';
import { biometricConsentRoutes } from './consent/biometric-consent.routes';
import { biometricProfileRoutes } from './profiles/biometric-profile.routes';
import { faceVerificationRoutes } from './verification/face-verification.routes';

const router = Router();

// Sub-routers under /api/v1/biometrics
router.use(biometricConsentRoutes);
router.use(biometricProfileRoutes);
router.use(faceVerificationRoutes);

export const biometricRoutes = router;
