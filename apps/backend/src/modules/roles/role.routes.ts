import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireInstitutionMembership } from '../../middleware/authorize';
import { roleController } from './role.controller';

const router = Router();

// System permissions catalog
router.get('/permissions', authenticate, roleController.listPermissions);

// Role querying & details
router.get('/', authenticate, requireInstitutionMembership, roleController.list);
router.get('/:id', authenticate, requireInstitutionMembership, roleController.getById);
router.get('/:id/permissions', authenticate, requireInstitutionMembership, roleController.getPermissions);

export const roleRoutes = router;
export default roleRoutes;
