import { Router } from 'express';
import { correctionController } from './correction.controller';
import { authenticate } from '../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../middleware/authorize';
import { validateBody, validateQuery, validateParams } from '../../middleware/validate';
import {
  createCorrectionRequestSchema,
  reviewCorrectionRequestSchema,
  correctionRequestQuerySchema,
  correctionRequestIdParamSchema,
} from './correction.validation';

const router = Router();

// Base middleware for all correction routes
router.use(authenticate, requireInstitutionMembership);

// -------------------------------------------------------------
// STUDENT ENDPOINTS
// -------------------------------------------------------------

// Submit correction request
router.post(
  '/',
  requirePermission('ATTENDANCE_READ_OWN', 'ATTENDANCE_RECORD_SUBMIT'),
  validateBody(createCorrectionRequestSchema),
  correctionController.submit
);

// List student's own requests
router.get(
  '/my-requests',
  requirePermission('ATTENDANCE_READ_OWN', 'ATTENDANCE_RECORD_SUBMIT'),
  validateQuery(correctionRequestQuerySchema),
  correctionController.listMyRequests
);

// Get student's own request details
router.get(
  '/my-requests/:id',
  requirePermission('ATTENDANCE_READ_OWN', 'ATTENDANCE_RECORD_SUBMIT'),
  validateParams(correctionRequestIdParamSchema),
  correctionController.getMyRequestById
);

// Student cancels own pending request
router.post(
  '/:id/cancel',
  requirePermission('ATTENDANCE_READ_OWN', 'ATTENDANCE_RECORD_SUBMIT'),
  validateParams(correctionRequestIdParamSchema),
  correctionController.cancel
);
router.patch(
  '/:id/cancel',
  requirePermission('ATTENDANCE_READ_OWN', 'ATTENDANCE_RECORD_SUBMIT'),
  validateParams(correctionRequestIdParamSchema),
  correctionController.cancel
);

// -------------------------------------------------------------
// REVIEWER / FACULTY / ADMIN ENDPOINTS
// -------------------------------------------------------------

// List all correction requests in institution (pending or filtered)
router.get(
  '/',
  requirePermission('ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_RECORD_VERIFY', 'ATTENDANCE_READ_ALL'),
  validateQuery(correctionRequestQuerySchema),
  correctionController.listReviewerRequests
);

// Reviewer views details of a correction request
router.get(
  '/:id',
  requirePermission('ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_RECORD_VERIFY', 'ATTENDANCE_READ_ALL'),
  validateParams(correctionRequestIdParamSchema),
  correctionController.getReviewerRequestById
);

// Reviewer approves request
router.post(
  '/:id/approve',
  requirePermission('ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_RECORD_VERIFY'),
  validateParams(correctionRequestIdParamSchema),
  validateBody(reviewCorrectionRequestSchema),
  correctionController.approve
);
router.patch(
  '/:id/approve',
  requirePermission('ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_RECORD_VERIFY'),
  validateParams(correctionRequestIdParamSchema),
  validateBody(reviewCorrectionRequestSchema),
  correctionController.approve
);

// Reviewer rejects request
router.post(
  '/:id/reject',
  requirePermission('ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_RECORD_VERIFY'),
  validateParams(correctionRequestIdParamSchema),
  validateBody(reviewCorrectionRequestSchema),
  correctionController.reject
);
router.patch(
  '/:id/reject',
  requirePermission('ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_RECORD_VERIFY'),
  validateParams(correctionRequestIdParamSchema),
  validateBody(reviewCorrectionRequestSchema),
  correctionController.reject
);

export const correctionRoutes = router;
