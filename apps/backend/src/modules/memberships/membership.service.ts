import { AuditAction, MembershipStatus, RoleScope } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/errorHandler';
import { auditService } from '../audit/audit.service';
import { membershipRepository } from './membership.repository';
import {
  CreateMembershipDto,
  MembershipQueryDto,
} from './membership.validation';
import { AdminUserContext } from '../institutions/institution.service';

export class MembershipService {
  /**
   * Add an existing user to an institution.
   */
  async createMembership(
    institutionId: string,
    dto: CreateMembershipDto,
    context: AdminUserContext
  ) {
    if (!context.isSuperAdmin && context.institutionId !== institutionId) {
      throw AppError.forbidden('Access denied: Cannot add members to another institution', 'ACCESS_DENIED');
    }

    // 1. Resolve user
    let user;
    if (dto.userId) {
      user = await prisma.user.findUnique({ where: { id: dto.userId } });
    } else if (dto.email) {
      user = await prisma.user.findFirst({
        where: { email: { equals: dto.email, mode: 'insensitive' } },
      });
    }

    if (!user) {
      throw AppError.notFound('User does not exist. Users must be registered before adding to an institution.', 'USER_NOT_FOUND');
    }

    // 2. Check duplicate membership
    const existingMembership = await membershipRepository.findByInstitutionAndUser(
      institutionId,
      user.id
    );
    if (existingMembership) {
      throw AppError.conflict(
        `User ${user.email} is already a member of this institution`,
        'MEMBERSHIP_ALREADY_EXISTS'
      );
    }

    // 3. Validate role
    const role = await prisma.role.findUnique({
      where: { id: dto.roleId },
    });
    if (!role) {
      throw AppError.notFound('Referenced role not found', 'ROLE_NOT_FOUND');
    }

    // Tenant check on role: must belong to this institution or be global
    if (role.institutionId !== null && role.institutionId !== institutionId) {
      throw AppError.badRequest(
        'Role does not belong to this institution',
        'INVALID_ROLE_INSTITUTION'
      );
    }

    // Privilege escalation defense: Non-super-admins cannot assign SUPER_ADMIN or global roles
    if (role.scope === RoleScope.GLOBAL && !context.isSuperAdmin) {
      throw AppError.forbidden(
        'Ordinary administrators cannot assign platform-level global roles',
        'PRIVILEGE_ESCALATION_FORBIDDEN'
      );
    }

    // 4. Create membership in transaction with audit
    let created;
    try {
      created = await prisma.$transaction(async (tx) => {
        const mem = await membershipRepository.create(
          {
            institutionId,
            userId: user.id,
            roleId: dto.roleId,
            memberNumber: dto.memberNumber,
            status: dto.status || MembershipStatus.ACTIVE,
          },
          tx
        );

        await auditService.log(
          {
            institutionId,
            actorUserId: context.userId,
            actorMembershipId: context.membershipId,
            action: AuditAction.CREATE,
            entityType: 'institution_memberships',
            entityId: mem.id,
            newState: {
              userId: user.id,
              roleId: dto.roleId,
              memberNumber: dto.memberNumber,
              status: mem.status,
            },
            requestId: context.requestId,
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
          },
          tx
        );

        return mem;
      });
    } catch (err: any) {
      if (err.code === 'P2002' || err.message?.includes('uq_user_per_institution')) {
        throw AppError.conflict('Membership already exists for this user in this institution', 'MEMBERSHIP_ALREADY_EXISTS');
      }
      throw err;
    }

    return created;
  }

  /**
   * List memberships for an institution.
   */
  async listMemberships(
    institutionId: string,
    query: MembershipQueryDto,
    context: AdminUserContext
  ) {
    if (!context.isSuperAdmin && context.institutionId !== institutionId) {
      throw AppError.forbidden('Access denied: Cannot query memberships outside your institution', 'ACCESS_DENIED');
    }

    return membershipRepository.findMany(institutionId, query);
  }

  /**
   * Get membership by ID.
   */
  async getMembership(
    institutionId: string,
    membershipId: string,
    context: AdminUserContext
  ) {
    const membership = await membershipRepository.findById(membershipId);
    if (!membership) {
      throw AppError.notFound('Membership not found', 'MEMBERSHIP_NOT_FOUND');
    }

    if (!context.isSuperAdmin && membership.institutionId !== institutionId) {
      throw AppError.forbidden('Access denied: Membership belongs to another institution', 'ACCESS_DENIED');
    }

    return membership;
  }

  /**
   * Activate a pending or suspended membership.
   */
  async activateMembership(
    institutionId: string,
    membershipId: string,
    context: AdminUserContext
  ) {
    const membership = await membershipRepository.findById(membershipId);
    if (!membership) {
      throw AppError.notFound('Membership not found', 'MEMBERSHIP_NOT_FOUND');
    }

    if (!context.isSuperAdmin && membership.institutionId !== institutionId) {
      throw AppError.forbidden('Access denied: Membership belongs to another institution', 'ACCESS_DENIED');
    }

    if (membership.status === MembershipStatus.ACTIVE) {
      return membership; // Idempotent
    }

    return prisma.$transaction(async (tx) => {
      const updated = await membershipRepository.updateStatus(membershipId, MembershipStatus.ACTIVE, tx);

      await auditService.log(
        {
          institutionId,
          actorUserId: context.userId,
          actorMembershipId: context.membershipId,
          action: AuditAction.UPDATE,
          entityType: 'institution_memberships',
          entityId: membershipId,
          previousState: { status: membership.status },
          newState: { status: MembershipStatus.ACTIVE },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
        tx
      );

      return updated;
    });
  }

  /**
   * Suspend a membership with Last-Admin protection.
   */
  async suspendMembership(
    institutionId: string,
    membershipId: string,
    reason: string | undefined,
    context: AdminUserContext
  ) {
    const membership = await membershipRepository.findById(membershipId);
    if (!membership) {
      throw AppError.notFound('Membership not found', 'MEMBERSHIP_NOT_FOUND');
    }

    if (!context.isSuperAdmin && membership.institutionId !== institutionId) {
      throw AppError.forbidden('Access denied: Membership belongs to another institution', 'ACCESS_DENIED');
    }

    // Self-suspension protection for administrators
    if (membership.userId === context.userId && membership.role.code === 'INSTITUTION_ADMIN') {
      throw AppError.forbidden('You cannot suspend your own administrative membership', 'CANNOT_SUSPEND_OWN_MEMBERSHIP');
    }

    return prisma.$transaction(async (tx) => {
      // Last-admin protection under concurrency lock
      if (membership.status === MembershipStatus.ACTIVE && (membership.role.code === 'INSTITUTION_ADMIN' || membership.role.code === 'SUPER_ADMIN')) {
        const activeAdminsCount = await membershipRepository.lockAndCountActiveAdmins(institutionId, tx);
        if (activeAdminsCount <= 1) {
          throw AppError.conflict(
            'Cannot suspend the last active administrator of this institution',
            'CANNOT_SUSPEND_LAST_ADMIN'
          );
        }
      }

      const updated = await membershipRepository.updateStatus(membershipId, MembershipStatus.SUSPENDED, tx);

      await auditService.log(
        {
          institutionId,
          actorUserId: context.userId,
          actorMembershipId: context.membershipId,
          action: AuditAction.UPDATE,
          entityType: 'institution_memberships',
          entityId: membershipId,
          previousState: { status: membership.status },
          newState: { status: MembershipStatus.SUSPENDED, reason },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
        tx
      );

      return updated;
    });
  }

  /**
   * Archive a membership with Last-Admin protection.
   */
  async archiveMembership(
    institutionId: string,
    membershipId: string,
    reason: string | undefined,
    context: AdminUserContext
  ) {
    const membership = await membershipRepository.findById(membershipId);
    if (!membership) {
      throw AppError.notFound('Membership not found', 'MEMBERSHIP_NOT_FOUND');
    }

    if (!context.isSuperAdmin && membership.institutionId !== institutionId) {
      throw AppError.forbidden('Access denied: Membership belongs to another institution', 'ACCESS_DENIED');
    }

    // Self-archive protection
    if (membership.userId === context.userId && membership.role.code === 'INSTITUTION_ADMIN') {
      throw AppError.forbidden('You cannot archive your own administrative membership', 'CANNOT_ARCHIVE_OWN_MEMBERSHIP');
    }

    return prisma.$transaction(async (tx) => {
      // Last-admin protection under concurrency lock
      if (membership.status === MembershipStatus.ACTIVE && (membership.role.code === 'INSTITUTION_ADMIN' || membership.role.code === 'SUPER_ADMIN')) {
        const activeAdminsCount = await membershipRepository.lockAndCountActiveAdmins(institutionId, tx);
        if (activeAdminsCount <= 1) {
          throw AppError.conflict(
            'Cannot archive the last active administrator of this institution',
            'CANNOT_ARCHIVE_LAST_ADMIN'
          );
        }
      }

      const updated = await membershipRepository.updateStatus(membershipId, MembershipStatus.ARCHIVED, tx);

      await auditService.log(
        {
          institutionId,
          actorUserId: context.userId,
          actorMembershipId: context.membershipId,
          action: AuditAction.UPDATE,
          entityType: 'institution_memberships',
          entityId: membershipId,
          previousState: { status: membership.status },
          newState: { status: MembershipStatus.ARCHIVED, reason },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
        tx
      );

      return updated;
    });
  }

  /**
   * Reactivate an eligible suspended or archived membership.
   */
  async reactivateMembership(
    institutionId: string,
    membershipId: string,
    context: AdminUserContext
  ) {
    return this.activateMembership(institutionId, membershipId, context);
  }

  /**
   * Change membership role with self-role modification defense, privilege escalation prevention,
   * last-admin demotion protection, and database trigger validation.
   */
  async changeMembershipRole(
    institutionId: string,
    membershipId: string,
    newRoleId: string,
    context: AdminUserContext
  ) {
    const membership = await membershipRepository.findById(membershipId);
    if (!membership) {
      throw AppError.notFound('Membership not found', 'MEMBERSHIP_NOT_FOUND');
    }

    if (!context.isSuperAdmin && membership.institutionId !== institutionId) {
      throw AppError.forbidden('Access denied: Membership belongs to another institution', 'ACCESS_DENIED');
    }

    // 1. Prevent users from changing their own privileged roles
    if (membership.userId === context.userId || context.membershipId === membershipId) {
      throw AppError.forbidden(
        'Security policy: You cannot modify your own administrative role',
        'CANNOT_MODIFY_OWN_ROLE'
      );
    }

    // 2. Validate new role exists and belongs to institution or global
    const newRole = await prisma.role.findUnique({
      where: { id: newRoleId },
    });
    if (!newRole) {
      throw AppError.notFound('Target role does not exist', 'ROLE_NOT_FOUND');
    }

    if (newRole.institutionId !== null && newRole.institutionId !== institutionId) {
      throw AppError.badRequest(
        'Target role belongs to another institution',
        'INVALID_ROLE_INSTITUTION'
      );
    }

    // 3. Prevent non-super-admins from assigning SUPER_ADMIN or global roles
    if (newRole.scope === RoleScope.GLOBAL && !context.isSuperAdmin) {
      throw AppError.forbidden(
        'Ordinary administrators cannot assign platform-level global roles',
        'PRIVILEGE_ESCALATION_FORBIDDEN'
      );
    }

    // 4. Execute role change inside transaction with concurrency locking
    return prisma.$transaction(async (tx) => {
      // Check last-admin demotion protection if currently active admin and new role is non-admin
      if (
        membership.status === MembershipStatus.ACTIVE &&
        (membership.role.code === 'INSTITUTION_ADMIN' || membership.role.code === 'SUPER_ADMIN') &&
        newRole.code !== 'INSTITUTION_ADMIN' &&
        newRole.code !== 'SUPER_ADMIN'
      ) {
        const activeAdminsCount = await membershipRepository.lockAndCountActiveAdmins(institutionId, tx);
        if (activeAdminsCount <= 1) {
          throw AppError.conflict(
            'Cannot demote the last active administrator of this institution',
            'CANNOT_DEMOTE_LAST_ADMIN'
          );
        }
      }

      const updated = await membershipRepository.updateRole(membershipId, newRoleId, tx);

      await auditService.log(
        {
          institutionId,
          actorUserId: context.userId,
          actorMembershipId: context.membershipId,
          action: AuditAction.ROLE_CHANGED,
          entityType: 'institution_memberships',
          entityId: membershipId,
          previousState: {
            roleId: membership.roleId,
            roleCode: membership.role.code,
          },
          newState: {
            roleId: newRoleId,
            roleCode: newRole.code,
          },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
        tx
      );

      return updated;
    });
  }
}

export const membershipService = new MembershipService();
