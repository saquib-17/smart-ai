import { Router } from 'express';
import { subjectOfferingController } from './subject-offering.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../middleware/validate';
import {
  createSubjectOfferingSchema,
  updateSubjectOfferingSchema,
  updateOfferingStatusSchema,
  subjectOfferingQuerySchema,
} from './subject-offering.validation';

const router = Router();

router.use(
  authenticate,
  requireInstitutionMembership,
  requirePermission('ENROLLMENT_MANAGE', 'SUBJECT_MANAGE')
);

router.post('/', validateBody(createSubjectOfferingSchema), subjectOfferingController.create);
router.get('/', validateQuery(subjectOfferingQuerySchema), subjectOfferingController.list);
router.get('/section/:classSectionId', subjectOfferingController.getBySection);
router.get('/subject/:subjectId', subjectOfferingController.getBySubject);
router.get('/:id', subjectOfferingController.getById);
router.patch('/:id', validateBody(updateSubjectOfferingSchema), subjectOfferingController.update);
router.patch('/:id/status', validateBody(updateOfferingStatusSchema), subjectOfferingController.updateStatus);
router.delete('/:id', subjectOfferingController.delete);

export const subjectOfferingRoutes = router;
