import { AuditAction, ConsentStatus, Prisma } from '@prisma/client';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../middleware/error-handler';
import { biometricConsentRepository } from './biometric-consent.repository';
import { GrantConsentDto, WithdrawConsentDto } from './biometric-consent.validation';
import { RequestContext } from '../../../types/express';

export class BiometricConsentService {
  /**
   * Explicitly grants biometric consent for an authenticated student.
   * Administrators and third parties are strictly prohibited from granting consent on behalf of a student.
   */
  async grantConsent(
    institutionId: string,
    studentMembershipId: string,
    dto: GrantConsentDto,
    context: RequestContext,
    actorUserId: string
  ) {
    // 1. Strict Ownership Enforcement: Caller MUST be the student themselves
    if (context.membershipId !== studentMembershipId) {
      throw AppError.forbidden(
        'Explicit biometric consent must be granted directly by the student. Administrators cannot grant consent on behalf of students.',
        'CONSENT_STUDENT_ONLY'
      );
    }

    // 2. Validate membership exists, belongs to tenant, and is active
    const membership = await prisma.institutionMembership.findFirst({
      where: {
        id: studentMembershipId,
        institutionId,
      },
      include: {
        role: true,
      },
    });

    if (!membership) {
      throw AppError.notFound('Student membership not found in this institution', 'MEMBERSHIP_NOT_FOUND');
    }

    if (membership.status !== 'ACTIVE') {
      throw AppError.badRequest(`Cannot grant consent for an inactive student membership (${membership.status})`, 'MEMBERSHIP_INACTIVE');
    }

    if (membership.role.code !== 'STUDENT') {
      throw AppError.forbidden(
        'Biometric consent can only be granted for students.',
        'CONSENT_STUDENT_ONLY'
      );
    }

    // 3. Check for existing active GRANTED consent
    const existing = await biometricConsentRepository.findActiveConsent(institutionId, studentMembershipId);
    if (existing) {
      return {
        alreadyGranted: true,
        consent: existing,
      };
    }

    // 4. Create new consent in a transaction with audit logging
    const consent = await prisma.$transaction(async (tx) => {
      const created = await biometricConsentRepository.create(
        {
          institutionId,
          studentMembershipId,
          consentVersion: dto.consentVersion,
          purpose: dto.purpose,
          status: ConsentStatus.GRANTED,
          consentedAt: new Date(),
          recordedByMembershipId: studentMembershipId,
        },
        tx
      );

      // Create immutable compliance audit log
      await tx.auditLog.create({
        data: {
          institutionId,
          actorUserId,
          actorMembershipId: studentMembershipId,
          action: AuditAction.CONSENT_GRANTED,
          entityType: 'biometric_consents',
          entityId: created.id,
          previousState: Prisma.JsonNull,
          newState: {
            consentId: created.id,
            status: created.status,
            version: created.consentVersion,
            purpose: created.purpose,
          },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
      });

      return created;
    });

    return {
      alreadyGranted: false,
      consent,
    };
  }

  /**
   * Withdraws an active biometric consent.
   * Updating status to WITHDRAWN automatically triggers trg_cascade_consent_withdrawal_to_profiles
   * in PostgreSQL, revoking any active biometric profiles linked to this consent.
   */
  async withdrawConsent(
    institutionId: string,
    studentMembershipId: string,
    dto: WithdrawConsentDto,
    context: RequestContext,
    actorUserId: string
  ) {
    // 1. Ownership enforcement: Student themselves must initiate withdrawal
    if (context.membershipId !== studentMembershipId && !context.isSuperAdmin) {
      throw AppError.forbidden(
        'Only the student or an authorized compliance officer may withdraw biometric consent',
        'CONSENT_WITHDRAWAL_DENIED'
      );
    }

    // 2. Locate active consent
    const activeConsent = await biometricConsentRepository.findActiveConsent(institutionId, studentMembershipId);
    if (!activeConsent) {
      throw AppError.badRequest(
        'No active biometric consent found for this student to withdraw',
        'NO_ACTIVE_CONSENT'
      );
    }

    // 3. Withdraw consent in an isolated transaction with strict row-level locking
    const withdrawnAt = new Date();
    const updatedConsent = await prisma.$transaction(async (tx) => {
      // Step 1 in lock hierarchy: Acquire exclusive row lock on student membership root
      await tx.$queryRawUnsafe(
        `SELECT id FROM institution_memberships WHERE id = $1::uuid FOR UPDATE`,
        studentMembershipId
      );

      // Step 2 in lock hierarchy: Lock active consent row FOR UPDATE
      const lockedConsents = await tx.$queryRawUnsafe<Array<{ id: string; status: string; consented_at: Date }>>(
        `SELECT id, status, consented_at FROM biometric_consents 
         WHERE id = $1::uuid AND status = 'GRANTED' 
         FOR UPDATE`,
        activeConsent.id
      );

      if (!lockedConsents.length) {
        throw AppError.badRequest(
          'No active biometric consent found for this student to withdraw',
          'NO_ACTIVE_CONSENT'
        );
      }

      const updated = await biometricConsentRepository.withdraw(institutionId, activeConsent.id, withdrawnAt, tx);

      // Create immutable compliance audit log
      await tx.auditLog.create({
        data: {
          institutionId,
          actorUserId,
          actorMembershipId: context.membershipId,
          action: AuditAction.CONSENT_WITHDRAWN,
          entityType: 'biometric_consents',
          entityId: updated.id,
          previousState: {
            status: activeConsent.status,
            consentedAt: activeConsent.consentedAt,
          },
          newState: {
            status: updated.status,
            withdrawnAt: updated.withdrawnAt,
            reason: dto.reason || 'Student exercised biometric consent withdrawal',
          },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
      });

      return updated;
    });

    return updatedConsent;
  }

  /**
   * Retrieves the current consent status for a student membership.
   */
  async getStatus(institutionId: string, studentMembershipId: string, context: RequestContext) {
    // Student can read own consent; Admins/Teachers with ATTENDANCE_READ_ALL can read
    const isSelf = context.membershipId === studentMembershipId;
    const canReadAll = context.permissions?.includes('ATTENDANCE_READ_ALL') || context.isSuperAdmin;

    if (!isSelf && !canReadAll) {
      throw AppError.forbidden('Access denied to student biometric consent status', 'ACCESS_DENIED');
    }

    const activeConsent = await biometricConsentRepository.findActiveConsent(institutionId, studentMembershipId);
    const latestConsent = await biometricConsentRepository.findLatestConsent(institutionId, studentMembershipId);

    return {
      hasActiveConsent: activeConsent !== null,
      activeConsent,
      latestConsent,
    };
  }

  /**
   * Retrieves full chronological consent history for compliance audit trail.
   */
  async getHistory(institutionId: string, studentMembershipId: string, context: RequestContext) {
    const isSelf = context.membershipId === studentMembershipId;
    const canReadAll = context.permissions?.includes('AUDIT_LOG_READ') || context.isSuperAdmin;

    if (!isSelf && !canReadAll) {
      throw AppError.forbidden('Access denied to student consent audit trail', 'ACCESS_DENIED');
    }

    return biometricConsentRepository.listHistory(institutionId, studentMembershipId);
  }
}

export const biometricConsentService = new BiometricConsentService();
