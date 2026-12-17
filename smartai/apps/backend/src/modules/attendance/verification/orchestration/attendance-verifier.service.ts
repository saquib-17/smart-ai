import crypto from 'crypto';
import {
  Prisma,
  SessionStatus,
  EnrollmentStatus,
  AttendanceStatus,
  AttendanceMethod,
  AttendanceVerificationStatus,
  VerificationMethod,
  AttemptResult,
  QrChallengeStatus,
} from '@prisma/client';
import { prisma } from '../../../../lib/prisma';
import { AppError } from '../../../../middleware/error-handler';
import { qrChallengeRepository } from '../qr/qr-challenge.repository';
import { geofenceService } from '../gps/geofence.service';
import { verificationAttemptRepository } from '../attempts/verification-attempt.repository';
import { failedVerificationTracker } from '../rate-limiter/verification-rate-limiter';
import { attendanceSessionRepository } from '../../sessions/attendance-session.repository';
import { studentEnrollmentRepository } from '../../../academic-relationships/student-enrollments/student-enrollment.repository';
import { biometricProfileRepository } from '../../../biometrics/profiles/biometric-profile.repository';
import { biometricConsentRepository } from '../../../biometrics/consent/biometric-consent.repository';
import { biometricCryptoService } from '../../../biometrics/crypto/biometric-crypto.service';
import { aiServiceClient } from '../../../biometrics/client/ai-service.client';
import { env } from '../../../../config/env';
import { MarkAttendanceDto } from '../../records/attendance-record.validation';

export interface VerifierContext {
  membershipId?: string;
  roleCode?: string;
  permissions?: string[];
  isSuperAdmin?: boolean;
}

export class AttendanceVerifierService {
  /**
   * Orchestrates the complete attendance verification and record-marking workflow.
   */
  async verifyAndMarkAttendance(
    institutionId: string,
    data: MarkAttendanceDto,
    context?: VerifierContext
  ) {
    // 1. Verify session exists in this institution
    const session = await attendanceSessionRepository.findById(institutionId, data.attendanceSessionId);
    if (!session) {
      throw AppError.notFound('Attendance session not found in this institution', 'SESSION_NOT_FOUND');
    }

    // 2. Enforce session active status
    if (session.status !== SessionStatus.ACTIVE) {
      throw AppError.badRequest(
        `Attendance can only be recorded for an active session (current status: ${session.status})`,
        'SESSION_NOT_ACTIVE'
      );
    }

    // 3. Verify student enrollment exists in this institution
    const enrollment = await studentEnrollmentRepository.findById(institutionId, data.studentEnrollmentId);
    if (!enrollment) {
      throw AppError.notFound(
        'Student enrollment not found in this institution',
        'ENROLLMENT_NOT_FOUND'
      );
    }

    // 4. Verify enrollment status is ACTIVE
    if (enrollment.status !== EnrollmentStatus.ACTIVE) {
      throw AppError.badRequest(
        `Cannot record attendance for a student with enrollment status ${enrollment.status}`,
        'ENROLLMENT_NOT_ACTIVE'
      );
    }

    // 5. Enforce section alignment between enrollment and session subject offering
    const offeringSectionId = session.subjectOffering?.classSection?.id;
    if (offeringSectionId && enrollment.classSectionId !== offeringSectionId) {
      throw AppError.badRequest(
        'Student enrollment class section does not match session offering class section',
        'SECTION_MISMATCH'
      );
    }

    // 6. Enforce student ownership for self-service attendance
    if (
      context &&
      !context.isSuperAdmin &&
      !context.permissions?.includes('ATTENDANCE_MANUAL_OVERRIDE') &&
      context.permissions?.includes('ATTENDANCE_RECORD_SUBMIT')
    ) {
      if (enrollment.studentMembershipId !== context.membershipId) {
        throw AppError.forbidden(
          'Students may only record attendance for their own enrollment',
          'ACCESS_DENIED'
        );
      }
    }

    // 7. Check for duplicate submission
    const existing = await prisma.attendanceRecord.findUnique({
      where: {
        uq_student_session_attendance: {
          attendanceSessionId: data.attendanceSessionId,
          studentEnrollmentId: data.studentEnrollmentId,
        },
      },
    });
    if (existing) {
      throw AppError.conflict(
        'Attendance has already been recorded for this student in this session',
        'ATTENDANCE_ALREADY_RECORDED'
      );
    }

    // 8. Check failure rate-limiting
    const throttleKey = `enrollment_${enrollment.id}`;
    if (failedVerificationTracker.isFailedThrottled(throttleKey, 5)) {
      throw new AppError(
        'Too many failed verification attempts for this enrollment. Please wait before retrying.',
        429,
        true,
        'RATE_LIMIT_EXCEEDED'
      );
    }

    const attendanceMethod = data.attendanceMethod ?? AttendanceMethod.FACE_GPS;

    // Disallow MANUAL attendance through verified check-in endpoint
    if (attendanceMethod === AttendanceMethod.MANUAL) {
      throw AppError.badRequest(
        'Manual attendance method cannot be submitted through self-service verified check-in. Use the manual override endpoint.',
        'MANUAL_METHOD_NOT_PERMITTED'
      );
    }

    // Verify method is allowed by session
    if (
      session.allowedAttendanceMethods &&
      !session.allowedAttendanceMethods.includes(attendanceMethod)
    ) {
      throw AppError.badRequest(
        `Attendance method ${attendanceMethod} is not permitted for this session`,
        'METHOD_NOT_ALLOWED'
      );
    }

    let qrChallengeId: string | null = null;
    let verificationMethod: VerificationMethod = VerificationMethod.GPS;
    let attemptMetadata: Prisma.InputJsonValue = {};

    // 9. Biometric Face Verification Check
    const requiresFace = session.faceVerificationEnabled === true || Boolean(data.faceImageBase64);
    if (requiresFace) {
      verificationMethod = VerificationMethod.FACE;

      // Validate presence of face image payload
      if (!data.faceImageBase64 || data.faceImageBase64.trim().length === 0) {
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.FACE,
          'FACE_IMAGE_REQUIRED',
          throttleKey
        );
        throw AppError.badRequest(
          'Face verification image is required for this attendance session',
          'FACE_IMAGE_REQUIRED'
        );
      }

      // Validate base64 structure and length
      const rawBase64 = data.faceImageBase64.trim();
      const parts = rawBase64.split(',');
      const base64Data = (parts.length > 1 ? parts[1] || '' : rawBase64).trim();
      const base64Regex = /^[A-Za-z0-9+/=]+$/;
      if (!base64Regex.test(base64Data) || base64Data.length < 64) {
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.FACE,
          'INVALID_IMAGE_PAYLOAD',
          throttleKey
        );
        throw AppError.badRequest(
          'Face image payload must be a valid base64-encoded image',
          'INVALID_IMAGE_PAYLOAD'
        );
      }

      // Verify active consent
      const consent = await biometricConsentRepository.findActiveConsent(
        institutionId,
        enrollment.studentMembershipId
      );
      if (!consent) {
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.FACE,
          'CONSENT_REQUIRED',
          throttleKey
        );
        throw AppError.badRequest(
          'Active biometric consent is required before face verification can be performed',
          'CONSENT_REQUIRED'
        );
      }

      // Verify active profile
      const profile = await biometricProfileRepository.findActiveProfile(
        institutionId,
        enrollment.studentMembershipId
      );
      if (!profile) {
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.FACE,
          'BIOMETRIC_PROFILE_NOT_FOUND',
          throttleKey
        );
        throw AppError.badRequest(
          'No active biometric profile found. Please complete facial biometric enrollment first.',
          'BIOMETRIC_PROFILE_NOT_FOUND'
        );
      }

      // Decrypt stored template in-memory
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
        const failureReason = err.code || 'CRYPTO_DECRYPTION_FAILURE';
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.FACE,
          failureReason,
          throttleKey
        );
        throw err;
      }

      // Decode submitted image
      const imageBuffer = Buffer.from(base64Data, 'base64');

      // Extract embedding via AI service
      let queryEmbeddingResult;
      try {
        queryEmbeddingResult = await aiServiceClient.extractEmbedding(imageBuffer);
      } catch (err: any) {
        const failureReason = err.code || 'AI_SERVICE_UNAVAILABLE';
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.FACE,
          failureReason,
          throttleKey
        );
        throw err;
      }

      // Compare embeddings
      let compareResult;
      try {
        compareResult = await aiServiceClient.compareEmbeddings(
          storedVector,
          queryEmbeddingResult.embedding,
          env.BIOMETRIC_MATCH_THRESHOLD
        );
      } catch (err: any) {
        const failureReason = err.code || 'AI_SERVICE_UNAVAILABLE';
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.FACE,
          failureReason,
          throttleKey
        );
        throw err;
      }

      attemptMetadata = {
        ...attemptMetadata,
        similarityScore: compareResult.similarityScore,
        distance: compareResult.distance,
        thresholdUsed: compareResult.thresholdUsed,
        confidence: queryEmbeddingResult.confidence,
      };

      if (!compareResult.isMatch) {
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.FACE,
          'FACE_MATCH_FAILED',
          throttleKey,
          attemptMetadata
        );
        throw AppError.badRequest(
          `Face biometric verification failed (similarity ${compareResult.similarityScore} < ${compareResult.thresholdUsed})`,
          'FACE_VERIFICATION_FAILED'
        );
      }

      // Update lastVerifiedAt on active profile
      await biometricProfileRepository.updateLastVerified(institutionId, profile.id, new Date());
    }

    // 10. QR Verification Check
    const requiresQr = attendanceMethod === AttendanceMethod.DYNAMIC_QR || (session.qrEnabled && Boolean(data.faceImageBase64));
    if (requiresQr || (session.qrEnabled && data.qrNonce)) {
      verificationMethod = VerificationMethod.QR;

      if (!data.qrNonce) {
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.QR,
          'QR_NONCE_REQUIRED',
          throttleKey
        );
        throw AppError.badRequest(
          'QR challenge nonce is required for dynamic QR attendance',
          'QR_NONCE_REQUIRED'
        );
      }

      const nonceHash = crypto.createHash('sha256').update(data.qrNonce).digest('hex');
      const challenge = await qrChallengeRepository.findByNonceHash(
        institutionId,
        data.attendanceSessionId,
        nonceHash
      );

      if (!challenge) {
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.QR,
          'QR_INVALID',
          throttleKey
        );
        throw AppError.badRequest(
          'Invalid QR challenge nonce for this attendance session',
          'QR_INVALID'
        );
      }

      if (challenge.status === QrChallengeStatus.CONSUMED) {
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.QR,
          'QR_ALREADY_CONSUMED',
          throttleKey
        );
        throw AppError.badRequest(
          'QR challenge has already been consumed and cannot be reused',
          'QR_ALREADY_CONSUMED'
        );
      }

      if (challenge.status === QrChallengeStatus.REVOKED) {
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.QR,
          'QR_REVOKED',
          throttleKey
        );
        throw AppError.badRequest(
          'QR challenge has been revoked',
          'QR_REVOKED'
        );
      }

      if (challenge.expiresAt.getTime() <= Date.now() || challenge.status === QrChallengeStatus.EXPIRED) {
        await this.recordFailure(
          institutionId,
          data.attendanceSessionId,
          data.studentEnrollmentId,
          VerificationMethod.QR,
          'QR_EXPIRED',
          throttleKey
        );
        throw AppError.badRequest(
          'QR challenge has expired',
          'QR_EXPIRED'
        );
      }

      qrChallengeId = challenge.id;
    }

    // 10. GPS Geofence Verification Check
    if (attendanceMethod === AttendanceMethod.FACE_GPS || (session.gpsVerificationEnabled && data.coordinates)) {
      if (attendanceMethod === AttendanceMethod.FACE_GPS) {
        verificationMethod = VerificationMethod.GPS;
      }

      if (data.coordinates) {
        if (session.geofenceLatitude === null || session.geofenceLongitude === null) {
          throw AppError.badRequest(
            'Session does not have authoritative geofence coordinates configured',
            'SESSION_GEOFENCE_NOT_CONFIGURED'
          );
        }

        const distance = geofenceService.calculateHaversineDistance(
          data.coordinates.latitude,
          data.coordinates.longitude,
          session.geofenceLatitude,
          session.geofenceLongitude
        );

        const allowedRadius = session.geofenceRadius ?? 35.0;
        attemptMetadata = {
          distanceMeters: distance,
          allowedRadiusMeters: allowedRadius,
          clientCoordinates: data.coordinates,
        };

        if (distance > allowedRadius) {
          await this.recordFailure(
            institutionId,
            data.attendanceSessionId,
            data.studentEnrollmentId,
            VerificationMethod.GPS,
            'GEOFENCE_EXCEEDED',
            throttleKey,
            attemptMetadata
          );
          throw AppError.badRequest(
            `Submitted location is outside the authorized geofence radius (${distance}m > ${allowedRadius}m)`,
            'GEOFENCE_EXCEEDED'
          );
        }
      }
    }

    // 11. Transactional Creation & Association
    try {
      const result = await prisma.$transaction(async (tx) => {
        // A. If face verification was required, acquire compatible shared locks in consistent hierarchy:
        // 1. institution_memberships FOR SHARE (blocks concurrent withdrawal/deletion/replacement)
        // 2. biometric_consents FOR SHARE
        // 3. biometric_profiles FOR SHARE
        if (requiresFace) {
          await tx.$queryRawUnsafe(
            `SELECT id FROM institution_memberships WHERE id = $1::uuid FOR SHARE`,
            enrollment.studentMembershipId
          );

          const lockedConsents = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
            `SELECT id, status FROM biometric_consents 
             WHERE institution_id = $1::uuid AND student_membership_id = $2::uuid AND status = 'GRANTED' 
             LIMIT 1 FOR SHARE`,
            institutionId,
            enrollment.studentMembershipId
          );
          const txConsent = lockedConsents[0] || null;
          if (!txConsent) {
            throw AppError.badRequest(
              'Biometric consent was withdrawn during attendance verification',
              'CONSENT_REQUIRED'
            );
          }

          const lockedProfiles = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
            `SELECT id, status FROM biometric_profiles 
             WHERE institution_id = $1::uuid AND student_membership_id = $2::uuid AND status = 'ACTIVE' 
             LIMIT 1 FOR SHARE`,
            institutionId,
            enrollment.studentMembershipId
          );
          const txProfile = lockedProfiles[0] || null;
          if (!txProfile) {
            throw AppError.badRequest(
              'Biometric profile was deleted or revoked during attendance verification',
              'BIOMETRIC_PROFILE_NOT_FOUND'
            );
          }
        }

        // B. If QR challenge used, atomically consume it
        if (qrChallengeId) {
          const consumed = await qrChallengeRepository.consumeAtomic(
            institutionId,
            qrChallengeId,
            tx
          );
          if (!consumed) {
            throw AppError.conflict(
              'QR challenge was already consumed or expired during concurrent submission',
              'QR_ALREADY_CONSUMED'
            );
          }
        }

        // C. Create VerificationAttempt with SUCCESS
        const attempt = await verificationAttemptRepository.create(
          {
            institutionId,
            attendanceSessionId: data.attendanceSessionId,
            studentEnrollmentId: data.studentEnrollmentId,
            verificationMethod,
            result: AttemptResult.SUCCESS,
            metadata: attemptMetadata,
          },
          tx
        );

        // C. Create AttendanceRecord
        const record = await tx.attendanceRecord.create({
          data: {
            institutionId,
            attendanceSessionId: data.attendanceSessionId,
            studentEnrollmentId: data.studentEnrollmentId,
            status: data.status ?? AttendanceStatus.PRESENT,
            attendanceMethod,
            verificationStatus: AttendanceVerificationStatus.VERIFIED,
            checkInAt: data.checkInAt ?? new Date(),
            isManuallyMarked: false,
            markedByMembershipId: null,
          },
        });

        // D. Link verification attempt to the attendance record
        // (Permitted by trigger trg_prevent_verification_attempt_modification)
        await verificationAttemptRepository.linkAttendanceRecord(
          institutionId,
          attempt.id,
          record.id,
          tx
        );

        return record;
      });

      return result;
    } catch (err: any) {
      if (err.code === 'P2002') {
        throw AppError.conflict(
          'Attendance has already been recorded for this student in this session',
          'ATTENDANCE_ALREADY_RECORDED'
        );
      }
      throw err;
    }
  }

  private async recordFailure(
    institutionId: string,
    attendanceSessionId: string,
    studentEnrollmentId: string,
    verificationMethod: VerificationMethod,
    failureReason: string,
    throttleKey: string,
    metadata?: Prisma.InputJsonValue
  ): Promise<void> {
    failedVerificationTracker.recordFailure(throttleKey);

    const resultType =
      failureReason === 'QR_EXPIRED'
        ? AttemptResult.EXPIRED
        : failureReason === 'QR_ALREADY_CONSUMED' || failureReason === 'QR_REVOKED'
        ? AttemptResult.REJECTED
        : AttemptResult.FAILED;

    await verificationAttemptRepository.create({
      institutionId,
      attendanceSessionId,
      studentEnrollmentId,
      verificationMethod,
      result: resultType,
      failureReason,
      metadata: metadata ?? undefined,
    });
  }
}

export const attendanceVerifierService = new AttendanceVerifierService();
