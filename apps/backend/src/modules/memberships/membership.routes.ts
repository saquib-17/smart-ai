import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../middleware/authorize';
import { membershipController } from './membership.controller';

const router = Router();

// 1. Creation & Querying
router.post(
  '/',
  authenticate,
  requireInstitutionMembership,
  requirePermission('USER_CREATE', 'USER_MANAGE_STATUS'),
  membershipController.create
);

router.get(
  '/',
  authenticate,
  requireInstitutionMembership,
  requirePermission('USER_READ'),
  membershipController.list
);

router.get(
  '/:id',
  authenticate,
  requireInstitutionMembership,
  requirePermission('USER_READ'),
  membershipController.getById
);

// 2. Lifecycle status transitions
router.post(
  '/:id/activate',
  authenticate,
  requireInstitutionMembership,
  requirePermission('USER_MANAGE_STATUS'),
  membershipController.activate
);

router.post(
  '/:id/suspend',
  authenticate,
  requireInstitutionMembership,
  requirePermission('USER_MANAGE_STATUS'),
  membershipController.suspend
);

router.post(
  '/:id/archive',
  authenticate,
  requireInstitutionMembership,
  requirePermission('USER_MANAGE_STATUS'),
  membershipController.archive
);

router.post(
  '/:id/reactivate',
  authenticate,
  requireInstitutionMembership,
  requirePermission('USER_MANAGE_STATUS'),
  membershipController.reactivate
);

// 3. Role assignment & mutation
router.patch(
  '/:id/role',
  authenticate,
  requireInstitutionMembership,
  requirePermission('USER_MANAGE_STATUS'),
  membershipController.changeRole
);

export const membershipRoutes = router;
export default membershipRoutes;
