import { Router } from 'express';
import { classroomController } from './classroom.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../middleware/validate';
import { createClassroomSchema, updateClassroomSchema, classroomQuerySchema } from './classroom.validation';

const router = Router();

router.use(authenticate, requireInstitutionMembership);

router.post('/', requirePermission('CLASSROOM_MANAGE'), validateBody(createClassroomSchema), classroomController.create);
router.get('/', requirePermission('CLASSROOM_MANAGE', 'ATTENDANCE_SESSION_CREATE'), validateQuery(classroomQuerySchema), classroomController.list);
router.get('/:id', requirePermission('CLASSROOM_MANAGE', 'ATTENDANCE_SESSION_CREATE'), classroomController.getById);
router.patch('/:id', requirePermission('CLASSROOM_MANAGE'), validateBody(updateClassroomSchema), classroomController.update);
router.delete('/:id', requirePermission('CLASSROOM_MANAGE'), classroomController.delete);

export const classroomRoutes = router;
