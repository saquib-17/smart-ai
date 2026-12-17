import { AuditAction } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/errorHandler';
import { auditService } from '../audit/audit.service';
import { userRepository } from './user.repository';
import { UserQueryDto, UpdateUserProfileDto } from './user.validation';
import { AdminUserContext } from '../institutions/institution.service';

export class UserService {
  /**
   * List users in an institution with search and filtering.
   */
  async listInstitutionUsers(
    institutionId: string,
    query: UserQueryDto,
    context: AdminUserContext
  ) {
    if (!context.isSuperAdmin && context.institutionId !== institutionId) {
      throw AppError.forbidden('Access denied: Cannot query users outside your institution', 'ACCESS_DENIED');
    }

    return userRepository.findUsersByInstitution(institutionId, query);
  }

  /**
   * Retrieve user profile details.
   */
  async getUserDetails(
    userId: string,
    institutionId: string | undefined,
    context: AdminUserContext
  ) {
    const isSelf = context.userId === userId;

    if (!context.isSuperAdmin && !isSelf && context.institutionId !== institutionId) {
      throw AppError.forbidden('Access denied: Cannot view user profile outside your institution', 'ACCESS_DENIED');
    }

    // If caller is not Super Admin and not viewing self, scope query to institution
    const scopedInstId = context.isSuperAdmin ? undefined : (institutionId || context.institutionId);
    const user = await userRepository.findById(userId, scopedInstId);

    if (!user) {
      throw AppError.notFound('User not found', 'USER_NOT_FOUND');
    }

    // Verify user actually belongs to institution if scoped
    if (scopedInstId && !isSelf && !context.isSuperAdmin && user.memberships.length === 0) {
      throw AppError.notFound('User not found in this institution', 'USER_NOT_FOUND');
    }

    return user;
  }

  /**
   * View user memberships across institutions (Super Admin / Self) or within institution.
   */
  async getUserMemberships(
    userId: string,
    institutionId: string | undefined,
    context: AdminUserContext
  ) {
    const isSelf = context.userId === userId;

    if (!context.isSuperAdmin && !isSelf && context.institutionId !== institutionId) {
      throw AppError.forbidden('Access denied: Cannot inspect memberships outside your institution', 'ACCESS_DENIED');
    }

    // Non-super-admins viewing other users can only see memberships within their own institution
    const filterInstId = (context.isSuperAdmin || isSelf) ? undefined : (institutionId || context.institutionId);
    return userRepository.findMembershipsByUserId(userId, filterInstId);
  }

  /**
   * Update permitted user profile fields.
   */
  async updateUserProfile(
    userId: string,
    dto: UpdateUserProfileDto,
    institutionId: string | undefined,
    context: AdminUserContext
  ) {
    const isSelf = context.userId === userId;

    // Caller must be self, or Super Admin, or Institution Admin with USER_UPDATE in same institution
    if (!context.isSuperAdmin && !isSelf) {
      const hasPerm = context.permissions?.includes('USER_UPDATE');
      if (!hasPerm || context.institutionId !== institutionId) {
        throw AppError.forbidden('Access denied: You cannot modify this user profile', 'ACCESS_DENIED');
      }

      // Verify target user belongs to caller's institution
      const membershipInInst = await prisma.institutionMembership.findFirst({
        where: {
          userId,
          institutionId: institutionId || context.institutionId,
        },
      });
      if (!membershipInInst) {
        throw AppError.forbidden(
          'Access denied: Target user is not a member of your institution',
          'ACCESS_DENIED'
        );
      }
    }

    const existingUser = await userRepository.findById(userId);
    if (!existingUser) {
      throw AppError.notFound('User not found', 'USER_NOT_FOUND');
    }

    const updated = await userRepository.updateProfile(userId, dto);

    // Audit log
    await auditService.log({
      institutionId: institutionId || context.institutionId || '00000000-0000-0000-0000-000000000000',
      actorUserId: context.userId,
      actorMembershipId: context.membershipId,
      action: AuditAction.UPDATE,
      entityType: 'users',
      entityId: userId,
      previousState: {
        firstName: existingUser.firstName,
        lastName: existingUser.lastName,
        phone: existingUser.phone,
      },
      newState: {
        firstName: updated.firstName,
        lastName: updated.lastName,
        phone: updated.phone,
      },
      requestId: context.requestId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    return updated;
  }
}

export const userService = new UserService();
