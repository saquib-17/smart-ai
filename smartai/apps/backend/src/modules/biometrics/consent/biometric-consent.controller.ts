import { Request, Response, NextFunction } from 'express';
import { biometricConsentService } from './biometric-consent.service';
import { GrantConsentDto, WithdrawConsentDto } from './biometric-consent.validation';
import { AppError } from '../../../middleware/error-handler';

export class BiometricConsentController {
  /**
   * POST /api/v1/biometrics/consent
   * Explicitly grants biometric consent for the authenticated student.
   */
  async grant(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const institutionId = req.institutionId!;
      const context = req.context!;
      const actorUserId = req.user!.sub;

      const studentMembershipId = (req.body.studentMembershipId as string) || context.membershipId;

      if (!studentMembershipId) {
        throw AppError.badRequest('Student membership ID is required', 'MEMBERSHIP_REQUIRED');
      }

      const dto: GrantConsentDto = req.body;
      const result = await biometricConsentService.grantConsent(
        institutionId,
        studentMembershipId,
        dto,
        context,
        actorUserId
      );

      res.status(result.alreadyGranted ? 200 : 201).json({
        success: true,
        message: result.alreadyGranted
          ? 'Active biometric consent already exists'
          : 'Biometric consent granted successfully',
        data: result.consent,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/biometrics/consent/withdraw
   * Withdraws an active biometric consent and triggers profile revocation.
   */
  async withdraw(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const institutionId = req.institutionId!;
      const context = req.context!;
      const actorUserId = req.user!.sub;

      const studentMembershipId = (req.body.studentMembershipId as string) || context.membershipId;

      if (!studentMembershipId) {
        throw AppError.badRequest('Student membership ID is required', 'MEMBERSHIP_REQUIRED');
      }

      const dto: WithdrawConsentDto = req.body;
      const consent = await biometricConsentService.withdrawConsent(
        institutionId,
        studentMembershipId,
        dto,
        context,
        actorUserId
      );

      res.status(200).json({
        success: true,
        message: 'Biometric consent successfully withdrawn. Active biometric profile has been revoked.',
        data: consent,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/biometrics/consent
   * Retrieves active/latest consent status.
   */
  async getStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const institutionId = req.institutionId!;
      const context = req.context!;

      const studentMembershipId =
        (req.query.studentMembershipId as string) || context.membershipId;

      if (!studentMembershipId) {
        throw AppError.badRequest('Student membership ID is required', 'MEMBERSHIP_REQUIRED');
      }

      const result = await biometricConsentService.getStatus(institutionId, studentMembershipId, context);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/biometrics/consent/history
   * Retrieves complete consent audit trail for a student.
   */
  async getHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const institutionId = req.institutionId!;
      const context = req.context!;

      const studentMembershipId =
        (req.query.studentMembershipId as string) || context.membershipId;

      if (!studentMembershipId) {
        throw AppError.badRequest('Student membership ID is required', 'MEMBERSHIP_REQUIRED');
      }

      const history = await biometricConsentService.getHistory(institutionId, studentMembershipId, context);

      res.status(200).json({
        success: true,
        data: history,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const biometricConsentController = new BiometricConsentController();
