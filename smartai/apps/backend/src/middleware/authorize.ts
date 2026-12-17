import { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from './errorHandler';
import { MembershipStatus } from '@prisma/client';

/**
 * Require and validate institution membership context.
 * Checks x-institution-id header or request parameters against user's active memberships.
 * Super Admins bypass tenant membership checks while adopting the tenant context.
 */
export const requireInstitutionMembership = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new AppError('Authentication required before tenant resolution', 401);
    }

    const institutionId =
      (req.headers['x-institution-id'] as string) ||
      req.params.institutionId ||
      req.user.institutionId;

    if (!institutionId) {
      throw new AppError('Institution context required (x-institution-id header missing)', 400);
    }

    // 1. Global Super Admin bypass
    if (req.user.isSuperAdmin) {
      req.institutionId = institutionId;
      if (req.context) {
        req.context.institutionId = institutionId;
        req.context.isSuperAdmin = true;
      }
      return next();
    }

    // 2. Query user's membership for the requested institution
    const membership = await prisma.institutionMembership.findFirst({
      where: {
        userId: req.user.sub,
        institutionId: institutionId,
      },
      include: {
        institution: true,
        role: {
          include: {
            permissions: {
              include: {
                permission: true,
              },
            },
          },
        },
      },
    });

    if (!membership) {
      throw new AppError('Access denied: You are not a member of this institution', 403);
    }

    if (!membership.institution || !membership.institution.isActive) {
      throw new AppError('Access denied: Institution is suspended or inactive', 403, true, 'INSTITUTION_SUSPENDED');
    }

    if (membership.status !== MembershipStatus.ACTIVE) {
      throw new AppError(`Access denied: Your membership is ${membership.status.toLowerCase()}`, 403);
    }

    // 3. Resolve permissions from role
    const permissions = membership.role.permissions.map((rp) => rp.permission.code);

    // 4. Populate request and context
    req.institutionId = institutionId;
    if (req.context) {
      req.context.institutionId = institutionId;
      req.context.membershipId = membership.id;
      req.context.roleCode = membership.role.code;
      req.context.permissions = permissions;
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Require at least one of the specified permissions.
 * Super Admins bypass permission checks.
 */
export const requirePermission = (...requiredPermissions: string[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    // Global Super Admin has universal platform access
    if (req.user.isSuperAdmin || req.context?.isSuperAdmin) {
      return next();
    }

    const userPermissions = req.context?.permissions || req.user.permissions || [];

    const hasPermission = requiredPermissions.some((perm) => userPermissions.includes(perm));

    if (!hasPermission) {
      throw new AppError('Forbidden: Insufficient permissions for this operation', 403);
    }

    next();
  };
};

/**
 * Require global Super Administrator privilege.
 */
export const requireSuperAdmin = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    throw new AppError('Authentication required', 401);
  }

  if (!req.user.isSuperAdmin && !req.context?.isSuperAdmin) {
    throw new AppError('Forbidden: Super Administrator access required', 403, true, 'SUPER_ADMIN_REQUIRED');
  }

  next();
};

/**
 * Require at least one of the specified role codes within the active context.
 * Super Admins bypass role code checks.
 */
export const requireRole = (...allowedRoles: string[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    if (req.user.isSuperAdmin || req.context?.isSuperAdmin) {
      return next();
    }

    const currentRole = req.context?.roleCode || req.user.roleCode;
    if (!currentRole || !allowedRoles.includes(currentRole)) {
      throw new AppError('Forbidden: Role not authorized for this operation', 403, true, 'ROLE_NOT_AUTHORIZED');
    }

    next();
  };
};

export default {
  requireInstitutionMembership,
  requirePermission,
  requireSuperAdmin,
  requireRole,
};
