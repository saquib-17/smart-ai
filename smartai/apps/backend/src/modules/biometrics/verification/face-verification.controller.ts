import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { faceVerifierService } from './face-verifier.service';

export const verifyFaceSchema = z.object({
  attendanceSessionId: z.string().uuid('Attendance session ID must be a valid UUID'),
  studentEnrollmentId: z.string().uuid('Student enrollment ID must be a valid UUID'),
  faceImageBase64: z.string().min(100, 'Invalid face image payload'),
  customThreshold: z.number().min(0).max(1).optional(),
});

export type VerifyFaceDto = z.infer<typeof verifyFaceSchema>;

export class FaceVerificationController {
  /**
   * POST /api/v1/biometrics/verify-face
   * Verifies a student's live face image against their enrolled encrypted template.
   */
  async verify(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const institutionId = req.institutionId!;
      const context = req.context!;
      const dto: VerifyFaceDto = req.body;

      const outcome = await faceVerifierService.verifyFace({
        institutionId,
        attendanceSessionId: dto.attendanceSessionId,
        studentEnrollmentId: dto.studentEnrollmentId,
        faceImageBase64: dto.faceImageBase64,
        customThreshold: dto.customThreshold,
        context,
      });

      res.status(200).json({
        success: true,
        message: 'Face biometric verification successful',
        data: {
          isMatch: outcome.isMatch,
          similarityScore: outcome.similarityScore,
          thresholdUsed: outcome.thresholdUsed,
          confidence: outcome.confidence,
          verificationAttemptId: outcome.verificationAttemptId,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const faceVerificationController = new FaceVerificationController();

