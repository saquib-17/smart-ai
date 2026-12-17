import { Router } from 'express';
import { studentEnrollmentController } from './student-enrollment.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../middleware/validate';
import {
  createStudentEnrollmentSchema,
  updateStudentEnrollmentSchema,
  updateEnrollmentStatusSchema,
  studentEnrollmentQuerySchema,
} from './student-enrollment.validation';

const router = Router();

router.get(
  '/my',
  authenticate,
  requireInstitutionMembership,
  studentEnrollmentController.getMyEnrollments
);

router.get(
  '/by-section/:classSectionId',
  authenticate,
  requireInstitutionMembership,
  requirePermission('ENROLLMENT_MANAGE', 'ATTENDANCE_SESSION_CREATE', 'ATTENDANCE_MANUAL_OVERRIDE'),
  studentEnrollmentController.getBySection
);

router.use(authenticate, requireInstitutionMembership, requirePermission('ENROLLMENT_MANAGE'));

router.post('/', validateBody(createStudentEnrollmentSchema), studentEnrollmentController.create);
router.get('/', validateQuery(studentEnrollmentQuerySchema), studentEnrollmentController.list);
router.get('/student/:studentId', studentEnrollmentController.getStudentHistory);
router.get('/:id', studentEnrollmentController.getById);
router.patch('/:id', validateBody(updateStudentEnrollmentSchema), studentEnrollmentController.update);
router.patch('/:id/status', validateBody(updateEnrollmentStatusSchema), studentEnrollmentController.updateStatus);
router.delete('/:id', studentEnrollmentController.delete);

export const studentEnrollmentRoutes = router;
