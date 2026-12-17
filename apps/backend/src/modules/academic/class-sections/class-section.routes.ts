import { Router } from 'express';
import { classSectionController } from './class-section.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../middleware/validate';
import {
  createClassSectionSchema,
  updateClassSectionSchema,
  classSectionQuerySchema,
} from './class-section.validation';

const router = Router();

router.use(authenticate, requireInstitutionMembership, requirePermission('SEMESTER_MANAGE'));

router.post('/', validateBody(createClassSectionSchema), classSectionController.create);
router.get('/', validateQuery(classSectionQuerySchema), classSectionController.list);
router.get('/:id', classSectionController.getById);
router.patch('/:id', validateBody(updateClassSectionSchema), classSectionController.update);
router.delete('/:id', classSectionController.delete);

export const classSectionRoutes = router;
