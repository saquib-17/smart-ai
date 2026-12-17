import { Request, Response, NextFunction } from 'express';
import { qrChallengeService, QrChallengeService } from './qr-challenge.service';

export class QrChallengeController {
  constructor(private service: QrChallengeService = qrChallengeService) {}

  generate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.generateChallenge(req.institutionId!, req.body);
      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  validate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.validateChallenge(req.institutionId!, req.body);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  revoke = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.revokeChallenge(req.institutionId!, req.params.id!);
      res.status(200).json({
        success: true,
        message: 'QR challenge revoked successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.getChallengeById(req.institutionId!, req.params.id!);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  listBySession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.listChallengesBySession(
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
}

export const qrChallengeController = new QrChallengeController();
