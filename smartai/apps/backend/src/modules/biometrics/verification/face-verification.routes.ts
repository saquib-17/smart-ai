import { Router } from 'express';
import { faceVerificationController, verifyFaceSchema } from './face-verification.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership } from '../../../middleware/authorize';
import { validateBody } from '../../../middleware/validate';

const router = Router();

router.use(authenticate);
router.use(requireInstitutionMembership);

router.post(
  '/verify-face',
  validateBody(verifyFaceSchema),
  faceVerificationController.verify.bind(faceVerificationController)
);

export const faceVerificationRoutes = router;
