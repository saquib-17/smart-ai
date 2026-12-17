import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireSuperAdmin } from '../../middleware/authorize';
import { institutionController } from './institution.controller';

const router = Router();

// 1. Super Admin Operations
router.post('/', authenticate, requireSuperAdmin, institutionController.create);
router.get('/', authenticate, requireSuperAdmin, institutionController.list);
router.patch('/:id/status', authenticate, requireSuperAdmin, institutionController.setStatus);

// 2. Institutional Details & Modification (Super Admin or Scoped Tenant Admin)
router.get('/:id', authenticate, institutionController.getById);
router.patch('/:id', authenticate, institutionController.update);
router.get('/:id/stats', authenticate, institutionController.getStats);

export const institutionRoutes = router;
export default institutionRoutes;
