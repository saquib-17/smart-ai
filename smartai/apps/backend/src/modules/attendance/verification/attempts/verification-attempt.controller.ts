import { Request, Response, NextFunction } from 'express';
import { verificationAttemptService, VerificationAttemptService } from './verification-attempt.service';

export class VerificationAttemptController {
  constructor(private service: VerificationAttemptService = verificationAttemptService) {}

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.getById(req.institutionId!, req.params.id!, {
        membershipId: req.context?.membershipId,
        roleCode: req.context?.roleCode,
        permissions: req.context?.permissions,
        isSuperAdmin: req.user?.isSuperAdmin || req.context?.isSuperAdmin,
      });
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.list(req.institutionId!, req.query as any, {
        membershipId: req.context?.membershipId,
        roleCode: req.context?.roleCode,
        permissions: req.context?.permissions,
        isSuperAdmin: req.user?.isSuperAdmin || req.context?.isSuperAdmin,
      });
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  };

  listBySession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.listBySession(
        req.institutionId!,
        req.params.sessionId!,
        req.query as any
      );
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  };

  listByStudent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.listByStudent(
        req.institutionId!,
        req.params.studentId!,
        req.query as any,
        {
          membershipId: req.context?.membershipId,
          roleCode: req.context?.roleCode,
          permissions: req.context?.permissions,
          isSuperAdmin: req.user?.isSuperAdmin || req.context?.isSuperAdmin,
        }
      );
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  };
}

export const verificationAttemptController = new VerificationAttemptController();
