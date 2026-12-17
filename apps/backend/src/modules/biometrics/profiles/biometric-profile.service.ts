import { AuditAction, BiometricProfileStatus, ConsentStatus, Prisma } from '@prisma/client';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../middleware/error-handler';
import { biometricProfileRepository } from './biometric-profile.repository';
import { biometricConsentRepository } from '../consent/biometric-consent.repository';
import { biometricCryptoService } from '../crypto/biometric-crypto.service';
import { aiServiceClient } from '../client/ai-service.client';
import { EnrollBiometricProfileDto } from './biometric-profile.validation';
import { RequestContext } from '../../../types/express';

export interface SafeBiometricProfile {
  id: string;
  institutionId: string;
  studentMembershipId: string;
  biometricConsentId: string;
  modelName: string;
  modelVersion: string;
  templateVersion: number;
  status: BiometricProfileStatus;
  enrolledAt: Date;
  lastVerifiedAt: Date | null;
  deletedAt: Date | null;
}

export class BiometricProfileService {
  /**
   * Enrolls a student's facial biometrics.
   * Extracts embedding via Python AI service, encrypts via AES-256-GCM, and persists encrypted template.
   */
  async enroll(
    institutionId: string,
    studentMembershipId: string,
    dto: EnrollBiometricProfileDto,
    context: RequestContext,
    actorUserId: string
  ) {
    // 1. Ownership & Authorization Check
    // Only the student themselves (or SuperAdmin/compliance officer during verified in-person kiosk) can enroll
    if (context.membershipId !== studentMembershipId && !context.isSuperAdmin) {
      throw AppError.forbidden(
        'Students must enroll their own facial biometric profile',
        'ENROLLMENT_OWNERSHIP_DENIED'
      );
    }

    // 2. Validate Student Membership
    const membership = await prisma.institutionMembership.findFirst({
      where: {
        id: studentMembershipId,
        institutionId,
      },
    });

    if (!membership) {
      throw AppError.notFound('Student membership not found in this institution', 'MEMBERSHIP_NOT_FOUND');
    }

    if (membership.status !== 'ACTIVE') {
      throw AppError.badRequest(
        `Cannot enroll biometrics for an inactive student membership (${membership.status})`,
        'MEMBERSHIP_INACTIVE'
      );
    }

    // 3. Confirm Active GRANTED Biometric Consent
    const activeConsent = await biometricConsentRepository.findActiveConsent(institutionId, studentMembershipId);
    if (!activeConsent || activeConsent.status !== ConsentStatus.GRANTED) {
      throw AppError.badRequest(
        'Active biometric consent is strictly required before facial enrollment. Please submit consent first.',
        'CONSENT_REQUIRED'
      );
    }

    // 4. Parse Base64 Image to Memory Buffer
    const parts = dto.faceImageBase64.split(',');
    const base64Data = (parts.length > 1 ? parts[1] || '' : dto.faceImageBase64).trim();

    const imageBuffer = Buffer.from(base64Data, 'base64');
    if (imageBuffer.length === 0) {
      throw AppError.badRequest('Decoded image buffer is empty', 'INVALID_IMAGE_PAYLOAD');
    }

    // 5. Send Image Buffer to Internal Python AI Service for Feature Extraction
    // Python AI service checks magic bytes, sharpness, brightness, single-face constraint, and returns 128-d vector
    const embeddingResult = await aiServiceClient.extractEmbedding(imageBuffer);

    // 6. Validate Returned Embedding
    if (!Array.isArray(embeddingResult.embedding) || embeddingResult.embedding.length !== 128) {
      throw new AppError(
        'Invalid facial embedding vector returned by AI inference engine',
        502,
        true,
        'INVALID_AI_EMBEDDING'
      );
    }

    // 7. Check for Existing Active Profile
    const existingActive = await biometricProfileRepository.findActiveProfile(institutionId, studentMembershipId);
    if (existingActive && !dto.replaceExisting) {
      throw AppError.conflict(
        'An active biometric profile already exists for this student. Supply replaceExisting=true to replace.',
        'ACTIVE_PROFILE_EXISTS'
      );
    }

    // 8. Encrypt 128-d Vector via AES-256-GCM
    const encryptedEnvelope = biometricCryptoService.encryptVector(
      institutionId,
      embeddingResult.embedding
    );

    // 9. Persist in Database Transaction with Row-Level Locking for Concurrency Safety
    const newProfile = await prisma.$transaction(async (tx) => {
      // Step 1 in lock hierarchy: Row lock to serialize concurrent enrollments and replacements for this student
      await tx.$queryRawUnsafe(
        `SELECT id FROM institution_memberships WHERE id = $1::uuid FOR UPDATE`,
        studentMembershipId
      );

      // Step 2 in lock hierarchy: Lock current active profile row FOR UPDATE
      const lockedProfiles = await tx.$queryRawUnsafe<Array<{ id: string; template_version: number }>>(
        `SELECT id, template_version FROM biometric_profiles 
         WHERE institution_id = $1::uuid AND student_membership_id = $2::uuid AND status = 'ACTIVE' 
         LIMIT 1 FOR UPDATE`,
        institutionId,
        studentMembershipId
      );

      const currentActive = lockedProfiles[0] || null;

      if (currentActive && !dto.replaceExisting) {
        throw AppError.conflict(
          'An active biometric profile already exists for this student. Supply replaceExisting=true to replace.',
          'ACTIVE_PROFILE_EXISTS'
        );
      }

      // If replacing, deactivate existing active profile
      if (currentActive) {
        await biometricProfileRepository.deactivate(institutionId, currentActive.id, tx);
      }

      const templateVersion = currentActive ? currentActive.template_version + 1 : 1;

      const created = await biometricProfileRepository.create(
        {
          institutionId,
          studentMembershipId,
          biometricConsentId: activeConsent.id,
          templateCiphertext: encryptedEnvelope.templateCiphertext,
          encryptionNonce: encryptedEnvelope.encryptionNonce,
          authenticationTag: encryptedEnvelope.authenticationTag,
          encryptionAlgorithm: encryptedEnvelope.encryptionAlgorithm,
          encryptionKeyVersion: encryptedEnvelope.encryptionKeyVersion,
          modelName: embeddingResult.modelName || 'SFace',
          modelVersion: embeddingResult.modelVersion || '2021dec',
          templateVersion,
          status: BiometricProfileStatus.ACTIVE,
          enrolledAt: new Date(),
        },
        tx
      );

      // Audit log entry (Privacy-safe: NO images, embeddings, or ciphertexts)
      await tx.auditLog.create({
        data: {
          institutionId,
          actorUserId,
          actorMembershipId: context.membershipId,
          action: currentActive ? AuditAction.UPDATE : AuditAction.CREATE,
          entityType: 'biometric_profiles',
          entityId: created.id,
          previousState: currentActive ? { profileId: currentActive.id, templateVersion: currentActive.template_version } : Prisma.JsonNull,
          newState: {
            profileId: created.id,
            templateVersion: created.templateVersion,
            modelName: created.modelName,
            modelVersion: created.modelVersion,
            status: created.status,
            detectionConfidence: embeddingResult.confidence,
          },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
      });

      return created;
    });

    // 10. Return Safe Representation (NO sensitive crypto columns exposed)
    return {
      id: newProfile.id,
      institutionId: newProfile.institutionId,
      studentMembershipId: newProfile.studentMembershipId,
      biometricConsentId: newProfile.biometricConsentId,
      modelName: newProfile.modelName,
      modelVersion: newProfile.modelVersion,
      templateVersion: newProfile.templateVersion,
      status: newProfile.status,
      enrolledAt: newProfile.enrolledAt,
      confidence: embeddingResult.confidence,
      processingTimeMs: embeddingResult.processingTimeMs,
    };
  }

  /**
   * Retrieves active profile metadata without exposing sensitive ciphertext.
   */
  async getActiveProfile(
    institutionId: string,
    studentMembershipId: string,
    context: RequestContext
  ): Promise<SafeBiometricProfile | null> {
    const isSelf = context.membershipId === studentMembershipId;
    const canReadAll = context.permissions?.includes('ATTENDANCE_READ_ALL') || context.isSuperAdmin;

    if (!isSelf && !canReadAll) {
      throw AppError.forbidden('Access denied to student biometric profile metadata', 'ACCESS_DENIED');
    }

    const profile = await biometricProfileRepository.findActiveProfile(institutionId, studentMembershipId);
    if (!profile) return null;

    return {
      id: profile.id,
      institutionId: profile.institutionId,
      studentMembershipId: profile.studentMembershipId,
      biometricConsentId: profile.biometricConsentId,
      modelName: profile.modelName,
      modelVersion: profile.modelVersion,
      templateVersion: profile.templateVersion,
      status: profile.status,
      enrolledAt: profile.enrolledAt,
      lastVerifiedAt: profile.lastVerifiedAt,
      deletedAt: profile.deletedAt,
    };
  }

  /**
   * Deletes a student's biometric profile (Right to Erasure / GDPR shredding).
   */
  async deleteProfile(
    institutionId: string,
    studentMembershipId: string,
    context: RequestContext,
    actorUserId: string
  ): Promise<void> {
    const isSelf = context.membershipId === studentMembershipId;
    const canManage = context.isSuperAdmin;

    if (!isSelf && !canManage) {
      throw AppError.forbidden('Access denied to delete biometric profile', 'ACCESS_DENIED');
    }

    const activeProfile = await biometricProfileRepository.findActiveProfile(institutionId, studentMembershipId);
    if (!activeProfile) {
      throw AppError.notFound('No active biometric profile found to delete', 'PROFILE_NOT_FOUND');
    }

    const scrubbed = biometricCryptoService.getScrubbedValues();

    await prisma.$transaction(async (tx) => {
      // Step 1 in lock hierarchy: Row lock to serialize deletion against concurrent verifications and replacements
      await tx.$queryRawUnsafe(
        `SELECT id FROM institution_memberships WHERE id = $1::uuid FOR UPDATE`,
        studentMembershipId
      );

      // Step 2 in lock hierarchy: Lock active profile row FOR UPDATE
      const lockedProfiles = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
        `SELECT id, status FROM biometric_profiles 
         WHERE institution_id = $1::uuid AND student_membership_id = $2::uuid AND status = 'ACTIVE' 
         LIMIT 1 FOR UPDATE`,
        institutionId,
        studentMembershipId
      );

      const profileToDelete = lockedProfiles[0] || null;

      if (!profileToDelete) {
        throw AppError.notFound('No active biometric profile found to delete', 'PROFILE_NOT_FOUND');
      }

      // 1. Shred cryptographic data and set DELETED
      await tx.biometricProfile.update({
        where: { id: profileToDelete.id },
        data: {
          status: BiometricProfileStatus.DELETED,
          deletedAt: new Date(),
          templateCiphertext: scrubbed.templateCiphertext,
          encryptionNonce: scrubbed.encryptionNonce,
          authenticationTag: scrubbed.authenticationTag,
        },
      });

      // 2. Audit log entry
      await tx.auditLog.create({
        data: {
          institutionId,
          actorUserId,
          actorMembershipId: context.membershipId,
          action: AuditAction.DELETE,
          entityType: 'biometric_profiles',
          entityId: profileToDelete.id,
          previousState: { status: profileToDelete.status },
          newState: { status: BiometricProfileStatus.DELETED, shredded: true },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
      });
    });
  }
}

export const biometricProfileService = new BiometricProfileService();

