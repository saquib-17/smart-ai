import { Router } from 'express';
import { academicYearController } from './academic-year.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../middleware/validate';
import {
  createAcademicYearSchema,
  updateAcademicYearSchema,
  academicYearQuerySchema,
} from './academic-year.validation';

const router = Router();

router.use(authenticate, requireInstitutionMembership, requirePermission('SEMESTER_MANAGE'));

router.post('/', validateBody(createAcademicYearSchema), academicYearController.create);
router.get('/', validateQuery(academicYearQuerySchema), academicYearController.list);
router.get('/:id', academicYearController.getById);
router.patch('/:id', validateBody(updateAcademicYearSchema), academicYearController.update);
router.patch('/:id/set-current', academicYearController.setCurrent);
router.delete('/:id', academicYearController.delete);

export const academicYearRoutes = router;
