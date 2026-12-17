import { Router } from 'express';
import { programController } from './program.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../middleware/validate';
import { createProgramSchema, updateProgramSchema, programQuerySchema } from './program.validation';

const router = Router();

router.use(authenticate, requireInstitutionMembership, requirePermission('PROGRAM_MANAGE'));

router.post('/', validateBody(createProgramSchema), programController.create);
router.get('/', validateQuery(programQuerySchema), programController.list);
router.get('/:id', programController.getById);
router.patch('/:id', validateBody(updateProgramSchema), programController.update);
router.delete('/:id', programController.delete);

export const programRoutes = router;
