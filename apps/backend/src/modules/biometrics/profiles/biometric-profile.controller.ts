import { Request, Response, NextFunction } from 'express';
import { biometricProfileService } from './biometric-profile.service';
import { EnrollBiometricProfileDto } from './biometric-profile.validation';
import { AppError } from '../../../middleware/error-handler';

export class BiometricProfileController {
  /**
   * POST /api/v1/biometrics/enroll
   * Enrolls a student's facial biometrics.
   */
  async enroll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const institutionId = req.institutionId!;
      const context = req.context!;
      const actorUserId = req.user!.sub;

      const studentMembershipId = (req.body.studentMembershipId as string) || context.membershipId;

      if (!studentMembershipId) {
        throw AppError.badRequest('Student membership ID is required for enrollment', 'MEMBERSHIP_REQUIRED');
      }

      const dto: EnrollBiometricProfileDto = req.body;
      const profile = await biometricProfileService.enroll(
        institutionId,
        studentMembershipId,
        dto,
        context,
        actorUserId
      );

      res.status(201).json({
        success: true,
        message: 'Facial biometrics enrolled and securely encrypted successfully',
        data: profile,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/biometrics/profile
   * Retrieves active profile metadata.
   */
  async getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const institutionId = req.institutionId!;
      const context = req.context!;

      const studentMembershipId =
        (req.query.studentMembershipId as string) || context.membershipId;

      if (!studentMembershipId) {
        throw AppError.badRequest('Student membership ID is required', 'MEMBERSHIP_REQUIRED');
      }

      const profile = await biometricProfileService.getActiveProfile(institutionId, studentMembershipId, context);

      if (!profile) {
        res.status(200).json({
          success: true,
          data: null,
          message: 'No active biometric profile found for this student',
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: profile,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/biometrics/profile
   * Right to Erasure / GDPR deletion of biometric profile.
   */
  async deleteProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const institutionId = req.institutionId!;
      const context = req.context!;
      const actorUserId = req.user!.sub;

      const studentMembershipId =
        (req.query.studentMembershipId as string) ||
        (req.body.studentMembershipId as string) ||
        context.membershipId;

      if (!studentMembershipId) {
        throw AppError.badRequest('Student membership ID is required', 'MEMBERSHIP_REQUIRED');
      }

      await biometricProfileService.deleteProfile(institutionId, studentMembershipId, context, actorUserId);

      res.status(200).json({
        success: true,
        message: 'Biometric profile shredded and deleted in compliance with privacy regulations',
      });
    } catch (error) {
      next(error);
    }
  }
}

export const biometricProfileController = new BiometricProfileController();
