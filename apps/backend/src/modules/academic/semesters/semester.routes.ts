import { Router } from 'express';
import { semesterController } from './semester.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../middleware/validate';
import { createSemesterSchema, updateSemesterSchema, semesterQuerySchema } from './semester.validation';

const router = Router();

router.use(authenticate, requireInstitutionMembership, requirePermission('SEMESTER_MANAGE'));

router.post('/', validateBody(createSemesterSchema), semesterController.create);
router.get('/', validateQuery(semesterQuerySchema), semesterController.list);
router.get('/:id', semesterController.getById);
router.patch('/:id', validateBody(updateSemesterSchema), semesterController.update);
router.delete('/:id', semesterController.delete);

export const semesterRoutes = router;
