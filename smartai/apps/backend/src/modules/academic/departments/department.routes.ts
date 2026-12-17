import { Router } from 'express';
import { departmentController } from './department.controller';
import { authenticate } from '../../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../../middleware/authorize';
import { validateBody, validateQuery } from '../../../middleware/validate';
import { createDepartmentSchema, updateDepartmentSchema, departmentQuerySchema } from './department.validation';

const router = Router();

// All department endpoints require authentication, active institution membership, and DEPARTMENT_MANAGE permission
router.use(authenticate, requireInstitutionMembership, requirePermission('DEPARTMENT_MANAGE'));

router.post('/', validateBody(createDepartmentSchema), departmentController.create);
router.get('/', validateQuery(departmentQuerySchema), departmentController.list);
router.get('/:id', departmentController.getById);
router.patch('/:id', validateBody(updateDepartmentSchema), departmentController.update);
router.delete('/:id', departmentController.delete);

export const departmentRoutes = router;
