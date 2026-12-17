import { Router } from 'express';
import { teacherAssignmentController } from './teacher-assignment.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../middleware/validate';
import {
  createTeacherAssignmentSchema,
  updateTeacherAssignmentSchema,
  updateAssignmentStatusSchema,
  teacherAssignmentQuerySchema,
} from './teacher-assignment.validation';

const router = Router();

router.get(
  '/my',
  authenticate,
  requireInstitutionMembership,
  teacherAssignmentController.getMyAssignments
);

router.use(
  authenticate,
  requireInstitutionMembership,
  requirePermission('ENROLLMENT_MANAGE', 'SUBJECT_MANAGE')
);

router.post('/', validateBody(createTeacherAssignmentSchema), teacherAssignmentController.create);
router.get('/', validateQuery(teacherAssignmentQuerySchema), teacherAssignmentController.list);
router.get('/teacher/:teacherId', teacherAssignmentController.getByTeacher);
router.get('/offering/:subjectOfferingId', teacherAssignmentController.getByOffering);
router.get('/:id', teacherAssignmentController.getById);
router.patch('/:id', validateBody(updateTeacherAssignmentSchema), teacherAssignmentController.update);
router.patch('/:id/status', validateBody(updateAssignmentStatusSchema), teacherAssignmentController.updateStatus);
router.delete('/:id', teacherAssignmentController.delete);

export const teacherAssignmentRoutes = router;
