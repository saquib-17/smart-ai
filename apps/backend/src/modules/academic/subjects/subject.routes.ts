import { Router } from 'express';
import { subjectController } from './subject.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../middleware/validate';
import { createSubjectSchema, updateSubjectSchema, subjectQuerySchema } from './subject.validation';

const router = Router();

router.use(authenticate, requireInstitutionMembership, requirePermission('SUBJECT_MANAGE'));

router.post('/', validateBody(createSubjectSchema), subjectController.create);
router.get('/', validateQuery(subjectQuerySchema), subjectController.list);
router.get('/:id', subjectController.getById);
router.patch('/:id', validateBody(updateSubjectSchema), subjectController.update);
router.delete('/:id', subjectController.delete);

export const subjectRoutes = router;
