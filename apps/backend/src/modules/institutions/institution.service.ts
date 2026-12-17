import { AuditAction } from '@prisma/client';
import { AppError } from '../../middleware/errorHandler';
import { auditService } from '../audit/audit.service';
import { institutionRepository } from './institution.repository';
import {
  CreateInstitutionDto,
  UpdateInstitutionDto,
  InstitutionQueryDto,
} from './institution.validation';

export interface AdminUserContext {
  userId: string;
  membershipId?: string;
  institutionId?: string;
  roleCode?: string;
  permissions?: string[];
  isSuperAdmin?: boolean;
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
}

export class InstitutionService {
  /**
   * Super Admin creates a new institution.
   */
  async createInstitution(dto: CreateInstitutionDto, context: AdminUserContext) {
    if (!context.isSuperAdmin) {
      throw AppError.forbidden('Only Super Administrators can create institutions', 'SUPER_ADMIN_REQUIRED');
    }

    // 1. Check code uniqueness
    const existingCode = await institutionRepository.findByCode(dto.code);
    if (existingCode) {
      throw AppError.conflict(`An institution with code '${dto.code}' already exists`, 'CODE_ALREADY_EXISTS');
    }

    // 2. Check slug uniqueness if provided
    if (dto.slug) {
      const existingSlug = await institutionRepository.findBySlug(dto.slug);
      if (existingSlug) {
        throw AppError.conflict(`An institution with slug '${dto.slug}' already exists`, 'SLUG_ALREADY_EXISTS');
      }
    }

    // 3. Create institution with default roles
    const institution = await institutionRepository.create(dto);

    // 4. Audit log
    await auditService.log({
      institutionId: institution.id,
      actorUserId: context.userId,
      actorMembershipId: context.membershipId,
      action: AuditAction.CREATE,
      entityType: 'institutions',
      entityId: institution.id,
      newState: {
        name: institution.name,
        code: institution.code,
        slug: institution.slug,
        isActive: institution.isActive,
      },
      requestId: context.requestId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    return institution;
  }

  /**
   * Super Admin lists institutions with pagination and search.
   */
  async listInstitutions(query: InstitutionQueryDto, context: AdminUserContext) {
    if (!context.isSuperAdmin) {
      throw AppError.forbidden('Only Super Administrators can list all institutions', 'SUPER_ADMIN_REQUIRED');
    }

    return institutionRepository.findMany(query);
  }

  /**
   * View institution details.
   * Super Admin or member of this institution with INSTITUTION_READ.
   */
  async getInstitution(id: string, context: AdminUserContext) {
    if (!context.isSuperAdmin && context.institutionId !== id) {
      throw AppError.forbidden('Access denied: You cannot view another institution', 'ACCESS_DENIED');
    }

    const institution = await institutionRepository.findById(id);
    if (!institution) {
      throw AppError.notFound('Institution not found', 'INSTITUTION_NOT_FOUND');
    }

    return institution;
  }

  /**
   * Update institution profile and settings.
   * Super Admin or Institution Admin for own institution.
   */
  async updateInstitution(id: string, dto: UpdateInstitutionDto, context: AdminUserContext) {
    if (!context.isSuperAdmin && context.institutionId !== id) {
      throw AppError.forbidden('Access denied: You cannot modify another institution', 'ACCESS_DENIED');
    }

    const institution = await institutionRepository.findById(id);
    if (!institution) {
      throw AppError.notFound('Institution not found', 'INSTITUTION_NOT_FOUND');
    }

    const updated = await institutionRepository.update(id, dto);

    // Audit log
    await auditService.log({
      institutionId: id,
      actorUserId: context.userId,
      actorMembershipId: context.membershipId,
      action: AuditAction.UPDATE,
      entityType: 'institutions',
      entityId: id,
      previousState: {
        name: institution.name,
        emailDomain: institution.emailDomain,
        city: institution.city,
      },
      newState: {
        name: updated.name,
        emailDomain: updated.emailDomain,
        city: updated.city,
      },
      requestId: context.requestId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    return updated;
  }

  /**
   * Activate or suspend an institution.
   * Super Admin only.
   */
  async setInstitutionStatus(
    id: string,
    isActive: boolean,
    reason: string | undefined,
    context: AdminUserContext
  ) {
    if (!context.isSuperAdmin) {
      throw AppError.forbidden('Only Super Administrators can change institution status', 'SUPER_ADMIN_REQUIRED');
    }

    const institution = await institutionRepository.findById(id);
    if (!institution) {
      throw AppError.notFound('Institution not found', 'INSTITUTION_NOT_FOUND');
    }

    if (institution.isActive === isActive) {
      return institution; // Idempotent
    }

    const updated = await institutionRepository.updateStatus(id, isActive);

    // Audit log
    await auditService.log({
      institutionId: id,
      actorUserId: context.userId,
      actorMembershipId: context.membershipId,
      action: AuditAction.UPDATE,
      entityType: 'institutions',
      entityId: id,
      previousState: { isActive: institution.isActive },
      newState: { isActive, reason },
      requestId: context.requestId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    return updated;
  }

  /**
   * Retrieve institution statistics.
   */
  async getInstitutionStats(id: string, context: AdminUserContext) {
    if (!context.isSuperAdmin && context.institutionId !== id) {
      throw AppError.forbidden('Access denied: You cannot view statistics for another institution', 'ACCESS_DENIED');
    }

    const institution = await institutionRepository.findById(id);
    if (!institution) {
      throw AppError.notFound('Institution not found', 'INSTITUTION_NOT_FOUND');
    }

    return institutionRepository.getStats(id);
  }
}

export const institutionService = new InstitutionService();
