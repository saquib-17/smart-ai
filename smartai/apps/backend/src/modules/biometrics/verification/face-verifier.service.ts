import { AttemptResult, BiometricProfileStatus, ConsentStatus, Prisma, VerificationMethod } from '@prisma/client';
import { AppError } from '../../../middleware/error-handler';
import { env } from '../../../config/env';
import { biometricProfileRepository } from '../profiles/biometric-profile.repository';
import { biometricConsentRepository } from '../consent/biometric-consent.repository';
import { biometricCryptoService } from '../crypto/biometric-crypto.service';
import { aiServiceClient } from '../client/ai-service.client';
import { verificationAttemptRepository } from '../../attendance/verification/attempts/verification-attempt.repository';
import { studentEnrollmentRepository } from '../../academic-relationships/student-enrollments/student-enrollment.repository';
import { failedVerificationTracker } from '../../attendance/verification/rate-limiter/verification-rate-limiter';
import { RequestContext } from '../../../types/express';

export interface VerifyFaceOptions {
  institutionId: string;
  studentEnrollmentId: string;
  attendanceSessionId: string;
  faceImageBase64: string;
  customThreshold?: number;
  throttleKey?: string;
  context?: RequestContext;
}

export interface FaceVerificationOutcome {
  isMatch: boolean;
  similarityScore: number;
  thresholdUsed: number;
  confidence: number;
  profileId: string;
  verificationAttemptId: string;
}

export class FaceVerifierService {
  /**
   * Executes authoritative face verification against the student's active biometric profile.
   * Decrypts the stored template in-memory, extracts the query embedding, and compares via cosine metric.
   * Records immutable VerificationAttempt audit trail for both SUCCESS and FAILURE.
   */
  async verifyFace(options: VerifyFaceOptions): Promise<FaceVerificationOutcome> {
    const {
      institutionId,
      studentEnrollmentId,
      attendanceSessionId,
      faceImageBase64,
      customThreshold,
      context,
    } = options;

    const throttleKey = options.throttleKey ?? `enrollment_${studentEnrollmentId}`;
    if (failedVerificationTracker.isFailedThrottled(throttleKey, 5)) {
      throw new AppError(
        'Too many failed verification attempts for this enrollment. Please wait before retrying.',
        429,
        true,
        'RATE_LIMIT_EXCEEDED'
      );
    }

    const threshold = customThreshold ?? env.BIOMETRIC_MATCH_THRESHOLD;

    // 1. Resolve student enrollment to get membership
    const enrollment = await studentEnrollmentRepository.findById(institutionId, studentEnrollmentId);
    if (!enrollment) {
      throw AppError.notFound('Student enrollment not found in this institution', 'ENROLLMENT_NOT_FOUND');
    }

    // Authorization & Ownership check:
    // Students can only perform face verification for their own enrollment
    if (context) {
      if (
        !context.isSuperAdmin &&
        !context.permissions?.includes('ATTENDANCE_MANAGE') &&
        !context.permissions?.includes('ATTENDANCE_CREATE')
      ) {
        if (enrollment.studentMembershipId !== context.membershipId) {
          throw AppError.forbidden(
            'Students may only perform face verification for their own enrollment',
            'ACCESS_DENIED'
          );
        }
      }
    }

    const studentMembershipId = enrollment.studentMembershipId;

    // 2. Confirm Active GRANTED Biometric Consent
    const consent = await biometricConsentRepository.findActiveConsent(institutionId, studentMembershipId);
    if (!consent || consent.status !== ConsentStatus.GRANTED) {
      failedVerificationTracker.recordFailure(throttleKey);
      await this.recordAttempt(
        institutionId,
        attendanceSessionId,
        studentEnrollmentId,
        AttemptResult.REJECTED,
        'CONSENT_WITHDRAWN_OR_MISSING',
        { error: 'No active GRANTED biometric consent on record' }
      );
      throw AppError.badRequest(
        'Student does not have active biometric consent. Facial verification cannot proceed.',
        'CONSENT_REQUIRED'
      );
    }

    // 3. Retrieve Student's Active Biometric Profile
    const profile = await biometricProfileRepository.findActiveProfile(institutionId, studentMembershipId);
    if (!profile || profile.status !== BiometricProfileStatus.ACTIVE) {
      failedVerificationTracker.recordFailure(throttleKey);
      await this.recordAttempt(
        institutionId,
        attendanceSessionId,
        studentEnrollmentId,
        AttemptResult.REJECTED,
        'BIOMETRIC_PROFILE_NOT_FOUND',
        { error: 'No active biometric profile enrolled' }
      );
      throw AppError.badRequest(
        'Active biometric profile not found for this student. Biometric enrollment must be completed first.',
        'BIOMETRIC_PROFILE_NOT_FOUND'
      );
    }

    // 4. Decode Submitted Image to In-Memory Buffer
    const parts = faceImageBase64.split(',');
    const base64Data = (parts.length > 1 ? parts[1] || '' : faceImageBase64).trim();
    const imageBuffer = Buffer.from(base64Data, 'base64');

    if (imageBuffer.length === 0) {
      failedVerificationTracker.recordFailure(throttleKey);
      await this.recordAttempt(
        institutionId,
        attendanceSessionId,
        studentEnrollmentId,
        AttemptResult.FAILED,
        'INVALID_IMAGE_PAYLOAD'
      );
      throw AppError.badRequest('Empty face image buffer', 'INVALID_IMAGE');
    }

    // 5. Decrypt Stored 128-d Vector In Memory
    let storedVector: number[];
    try {
      storedVector = biometricCryptoService.decryptVector(institutionId, {
        templateCiphertext: profile.templateCiphertext,
        encryptionNonce: profile.encryptionNonce,
        authenticationTag: profile.authenticationTag,
        encryptionAlgorithm: profile.encryptionAlgorithm,
        encryptionKeyVersion: profile.encryptionKeyVersion,
      });
    } catch (err: any) {
      failedVerificationTracker.recordFailure(throttleKey);
      await this.recordAttempt(
        institutionId,
        attendanceSessionId,
        studentEnrollmentId,
        AttemptResult.FAILED,
        'CRYPTO_DECRYPTION_FAILURE'
      );
      throw err;
    }

    // 6. Extract Embedding from Submitted Image via Python AI Service
    let extracted: { embedding: number[]; confidence: number; processingTimeMs: number };
    try {
      extracted = await aiServiceClient.extractEmbedding(imageBuffer);
    } catch (err: any) {
      failedVerificationTracker.recordFailure(throttleKey);
      // Record failure attempt for face detection errors
      const failureReason = err.code || 'FACE_DETECTION_FAILED';
      await this.recordAttempt(
        institutionId,
        attendanceSessionId,
        studentEnrollmentId,
        AttemptResult.FAILED,
        failureReason,
        { details: err.message }
      );
      throw err;
    }

    // 7. Perform Cosine Similarity Comparison
    let compareResult;
    try {
      compareResult = await aiServiceClient.compareEmbeddings(
        storedVector,
        extracted.embedding,
        threshold
      );
    } catch (err: any) {
      failedVerificationTracker.recordFailure(throttleKey);
      const failureReason = err.code || 'AI_SERVICE_UNAVAILABLE';
      await this.recordAttempt(
        institutionId,
        attendanceSessionId,
        studentEnrollmentId,
        AttemptResult.FAILED,
        failureReason,
        { details: err.message }
      );
      throw err;
    }

    // 7.5. Re-verify consent and profile in case of concurrent withdrawal or deletion during inference
    // Uses consistent lock hierarchy: institution_memberships (FOR SHARE) -> biometric_consents (FOR SHARE) -> biometric_profiles (FOR SHARE)
    const { prisma } = await import('../../../lib/prisma');
    const [consents, profiles] = await prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(
        `SELECT id FROM institution_memberships WHERE id = $1::uuid FOR SHARE`,
        studentMembershipId
      );
      const c = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
        `SELECT id, status FROM biometric_consents WHERE institution_id = $1::uuid AND student_membership_id = $2::uuid AND status = 'GRANTED' LIMIT 1 FOR SHARE`,
        institutionId,
        studentMembershipId
      );
      const p = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
        `SELECT id, status FROM biometric_profiles WHERE institution_id = $1::uuid AND student_membership_id = $2::uuid AND status = 'ACTIVE' LIMIT 1 FOR SHARE`,
        institutionId,
        studentMembershipId
      );
      return [c, p];
    });

    if (!consents.length) {
      throw AppError.badRequest(
        'Biometric consent was withdrawn during face verification',
        'CONSENT_REQUIRED'
      );
    }
    if (!profiles.length || profiles[0]?.id !== profile.id) {
      throw AppError.badRequest(
        'Biometric profile was deleted or revoked during face verification',
        'BIOMETRIC_PROFILE_NOT_FOUND'
      );
    }

    const isMatch = compareResult.isMatch;

    // 8. Record Immutable VerificationAttempt
    const attempt = await this.recordAttempt(
      institutionId,
      attendanceSessionId,
      studentEnrollmentId,
      isMatch ? AttemptResult.SUCCESS : AttemptResult.FAILED,
      isMatch ? null : 'FACE_MATCH_FAILED',
      {
        similarityScore: compareResult.similarityScore,
        distance: compareResult.distance,
        thresholdUsed: compareResult.thresholdUsed,
        detectionConfidence: extracted.confidence,
        metric: 'cosine',
        isProvisionalThreshold: compareResult.isProvisionalThreshold,
        modelName: profile.modelName,
        modelVersion: profile.modelVersion,
      }
    );

    if (!isMatch) {
      failedVerificationTracker.recordFailure(throttleKey);
      throw AppError.badRequest(
        `Face verification failed: Biometric similarity score (${compareResult.similarityScore}) is below required threshold (${compareResult.thresholdUsed})`,
        'FACE_VERIFICATION_FAILED'
      );
    }

    // Reset rate limiter failure tracker on success
    failedVerificationTracker.reset(throttleKey);

    // 9. Update lastVerifiedAt on active biometric profile
    await biometricProfileRepository.updateLastVerified(institutionId, profile.id, new Date());

    return {
      isMatch: true,
      similarityScore: compareResult.similarityScore,
      thresholdUsed: compareResult.thresholdUsed,
      confidence: extracted.confidence,
      profileId: profile.id,
      verificationAttemptId: attempt.id,
    };
  }

  private async recordAttempt(
    institutionId: string,
    attendanceSessionId: string,
    studentEnrollmentId: string,
    result: AttemptResult,
    failureReason: string | null = null,
    metadata?: Prisma.InputJsonValue
  ) {
    return verificationAttemptRepository.create({
      institutionId,
      attendanceSessionId,
      studentEnrollmentId,
      verificationMethod: VerificationMethod.FACE,
      result,
      failureReason: failureReason ?? undefined,
      metadata: metadata ?? undefined,
    });
  }
}

export const faceVerifierService = new FaceVerifierService();

