import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../middleware/authorize';
import { authService } from '../auth/auth.service';
import { userController } from './user.controller';

const router = Router();

// GET /api/v1/users/me - Current user profile
router.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await authService.getCurrentUser(req.user!.sub);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/users/me/tenant-context - Validated tenant context for requested institution
router.get(
  '/me/tenant-context',
  authenticate,
  requireInstitutionMembership,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(200).json({
        success: true,
        data: {
          institutionId: req.institutionId,
          membershipId: req.context?.membershipId,
          roleCode: req.context?.roleCode,
          permissions: req.context?.permissions || [],
          isSuperAdmin: req.context?.isSuperAdmin || false,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/users/test-permission - Test permission enforcement
router.get(
  '/test-permission',
  authenticate,
  requireInstitutionMembership,
  requirePermission('ATTENDANCE_RECORD_VERIFY'),
  (_req: Request, res: Response): void => {
    res.status(200).json({ success: true, message: 'Permission verified' });
  }
);

// ==========================================
// Institutional User Management (Slice 9)
// ==========================================

// GET /api/v1/users - List institution users
router.get(
  '/',
  authenticate,
  requireInstitutionMembership,
  requirePermission('USER_READ'),
  userController.list
);

// GET /api/v1/users/:id - View user profile
router.get(
  '/:id',
  authenticate,
  requireInstitutionMembership,
  userController.getById
);

// GET /api/v1/users/:id/memberships - View user memberships
router.get(
  '/:id/memberships',
  authenticate,
  requireInstitutionMembership,
  userController.getMemberships
);

// PATCH /api/v1/users/:id - Update permitted user profile fields
router.patch(
  '/:id',
  authenticate,
  requireInstitutionMembership,
  userController.updateProfile
);

export const userRoutes = router;
export default userRoutes;
