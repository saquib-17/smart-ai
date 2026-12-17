import crypto from 'crypto';
import { QrChallengeRepository, qrChallengeRepository } from './qr-challenge.repository';
import { GenerateQrChallengeDto, ValidateQrChallengeDto, QrChallengeQueryDto } from './qr-challenge.validation';
import { attendanceSessionRepository } from '../../sessions/attendance-session.repository';
import { AppError } from '../../../../middleware/error-handler';
import { SessionStatus, QrChallengeStatus } from '@prisma/client';

export class QrChallengeService {
  constructor(private repo: QrChallengeRepository = qrChallengeRepository) {}

  /**
   * Generates a cryptographically secure dynamic QR challenge.
   * Stores SHA-256 hash in database; returns the plaintext nonce to caller (never persisted).
   */
  async generateChallenge(institutionId: string, data: GenerateQrChallengeDto) {
    // 1. Verify session exists in tenant
    const session = await attendanceSessionRepository.findById(institutionId, data.attendanceSessionId);
    if (!session) {
      throw AppError.notFound('Attendance session not found in this institution', 'SESSION_NOT_FOUND');
    }

    // 2. Enforce active session status
    if (session.status !== SessionStatus.ACTIVE) {
      throw AppError.badRequest(
        `QR challenges can only be generated for active sessions (current status: ${session.status})`,
        'SESSION_NOT_ACTIVE'
      );
    }

    // 3. Enforce QR attendance enabled on session
    if (!session.qrEnabled) {
      throw AppError.badRequest(
        'QR attendance is disabled for this session',
        'QR_ATTENDANCE_DISABLED'
      );
    }

    // 4. Generate 256-bit cryptographic nonce
    const nonce = crypto.randomBytes(32).toString('hex');
    const nonceHash = crypto.createHash('sha256').update(nonce).digest('hex');

    const validitySeconds = data.validitySeconds || 60;
    const expiresAt = new Date(Date.now() + validitySeconds * 1000);

    // 5. Persist challenge (storing ONLY hash)
    const challenge = await this.repo.create({
      institutionId,
      attendanceSessionId: data.attendanceSessionId,
      nonceHash,
      expiresAt,
    });

    // 6. Return challenge metadata + plaintext nonce (transient, never in DB)
    return {
      id: challenge.id,
      institutionId: challenge.institutionId,
      attendanceSessionId: challenge.attendanceSessionId,
      nonce, // Plaintext nonce for QR code rendering
      expiresAt: challenge.expiresAt,
      issuedAt: challenge.issuedAt,
      status: challenge.status,
    };
  }

  /**
   * Validates a challenge nonce against a session.
   */
  async validateChallenge(institutionId: string, data: ValidateQrChallengeDto) {
    const nonceHash = crypto.createHash('sha256').update(data.nonce).digest('hex');

    const challenge = await this.repo.findByNonceHash(
      institutionId,
      data.attendanceSessionId,
      nonceHash
    );

    if (!challenge) {
      return {
        valid: false,
        reason: 'QR_NOT_FOUND',
        message: 'QR challenge not found for this session',
      };
    }

    if (challenge.status === QrChallengeStatus.CONSUMED) {
      return {
        valid: false,
        reason: 'QR_ALREADY_CONSUMED',
        message: 'This QR challenge has already been used',
        challengeId: challenge.id,
      };
    }

    if (challenge.status === QrChallengeStatus.REVOKED) {
      return {
        valid: false,
        reason: 'QR_REVOKED',
        message: 'This QR challenge has been revoked',
        challengeId: challenge.id,
      };
    }

    if (challenge.expiresAt.getTime() <= Date.now() || challenge.status === QrChallengeStatus.EXPIRED) {
      return {
        valid: false,
        reason: 'QR_EXPIRED',
        message: 'This QR challenge has expired',
        challengeId: challenge.id,
      };
    }

    return {
      valid: true,
      challengeId: challenge.id,
      expiresAt: challenge.expiresAt,
      status: challenge.status,
    };
  }

  /**
   * Sanitizes challenge model to strictly prevent exposing internal nonceHash to clients.
   */
  private sanitizeChallenge<T extends Record<string, any>>(challenge: T) {
    const { nonceHash, ...sanitized } = challenge;
    return sanitized;
  }

  /**
   * Revoke an active QR challenge.
   */
  async revokeChallenge(institutionId: string, id: string) {
    const challenge = await this.repo.findById(institutionId, id);
    if (!challenge) {
      throw AppError.notFound('QR challenge not found', 'CHALLENGE_NOT_FOUND');
    }

    if (challenge.status === QrChallengeStatus.CONSUMED) {
      throw AppError.badRequest('Cannot revoke an already consumed challenge', 'ALREADY_CONSUMED');
    }

    const revoked = await this.repo.revoke(institutionId, id);
    return this.sanitizeChallenge(revoked);
  }

  /**
   * Retrieve challenge by ID.
   */
  async getChallengeById(institutionId: string, id: string) {
    const challenge = await this.repo.findById(institutionId, id);
    if (!challenge) {
      throw AppError.notFound('QR challenge not found', 'CHALLENGE_NOT_FOUND');
    }
    return this.sanitizeChallenge(challenge);
  }

  /**
   * List challenges for a session.
   */
  async listChallengesBySession(
    institutionId: string,
    attendanceSessionId: string,
    query: QrChallengeQueryDto
  ) {
    const session = await attendanceSessionRepository.findById(institutionId, attendanceSessionId);
    if (!session) {
      throw AppError.notFound('Attendance session not found in this institution', 'SESSION_NOT_FOUND');
    }

    const result = await this.repo.listBySession(institutionId, attendanceSessionId, {
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      status: query.status,
    });

    return {
      ...result,
      data: result.data.map((c) => this.sanitizeChallenge(c)),
    };
  }
}

export const qrChallengeService = new QrChallengeService();
