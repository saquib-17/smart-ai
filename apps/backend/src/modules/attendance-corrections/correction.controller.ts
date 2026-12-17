import { Request, Response, NextFunction } from 'express';
import { correctionService, AuditContext } from './correction.service';
import { AppError } from '../../middleware/error-handler';
import { CreateCorrectionRequestInput, ReviewCorrectionRequestInput, CorrectionRequestQuery } from './correction.validation';

export class CorrectionController {
  private getAuditContext = (req: Request): AuditContext => {
    return {
      userId: req.user?.sub,
      membershipId: req.context?.membershipId,
      roleCode: req.context?.roleCode,
      isSuperAdmin: Boolean(req.user?.isSuperAdmin || req.context?.isSuperAdmin),
      requestId: req.context?.requestId,
      ipAddress: req.context?.ipAddress || req.ip,
      userAgent: req.context?.userAgent || req.headers['user-agent'],
    };
  };

  // --- Student Endpoints ---

  submit = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const studentMembershipId = req.context?.membershipId;

      if (!studentMembershipId) {
        throw AppError.forbidden('Active student membership required', 'MEMBERSHIP_REQUIRED');
      }

      const body = req.body as CreateCorrectionRequestInput;
      const request = await correctionService.submitRequest(
        institutionId,
        studentMembershipId,
        body,
        this.getAuditContext(req)
      );

      res.status(201).json({
        success: true,
        data: request,
        message: 'Attendance correction request submitted successfully',
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };

  listMyRequests = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const studentMembershipId = req.context?.membershipId;

      if (!studentMembershipId) {
        throw AppError.forbidden('Active student membership required', 'MEMBERSHIP_REQUIRED');
      }

      const query = req.query as unknown as CorrectionRequestQuery;
      const result = await correctionService.listStudentRequests(
        institutionId,
        studentMembershipId,
        query
      );

      res.status(200).json({
        success: true,
        data: result.requests,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages,
        },
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };

  getMyRequestById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const studentMembershipId = req.context?.membershipId;
      const id = req.params.id as string;

      if (!studentMembershipId) {
        throw AppError.forbidden('Active student membership required', 'MEMBERSHIP_REQUIRED');
      }

      const request = await correctionService.getStudentRequest(
        institutionId,
        id,
        studentMembershipId
      );

      res.status(200).json({
        success: true,
        data: request,
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };

  cancel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const studentMembershipId = req.context?.membershipId;
      const id = req.params.id as string;

      if (!studentMembershipId) {
        throw AppError.forbidden('Active student membership required', 'MEMBERSHIP_REQUIRED');
      }

      const result = await correctionService.cancelRequest(
        institutionId,
        id,
        studentMembershipId,
        this.getAuditContext(req)
      );

      res.status(200).json({
        success: true,
        data: result,
        message: 'Correction request cancelled successfully',
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };

  // --- Reviewer Endpoints ---

  listReviewerRequests = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const query = req.query as unknown as CorrectionRequestQuery;

      const result = await correctionService.listReviewerRequests(institutionId, query);

      res.status(200).json({
        success: true,
        data: result.requests,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages,
        },
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };

  getReviewerRequestById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const id = req.params.id as string;

      const request = await correctionService.getReviewerRequest(institutionId, id);

      res.status(200).json({
        success: true,
        data: request,
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };

  approve = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const reviewerMembershipId = req.context?.membershipId;
      const id = req.params.id as string;

      if (!reviewerMembershipId) {
        throw AppError.forbidden('Active reviewer membership required', 'MEMBERSHIP_REQUIRED');
      }

      const body = (req.body || {}) as ReviewCorrectionRequestInput;
      const result = await correctionService.approveRequest(
        institutionId,
        id,
        reviewerMembershipId,
        body,
        this.getAuditContext(req)
      );

      res.status(200).json({
        success: true,
        data: result,
        message: 'Attendance correction request approved and attendance record updated',
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };

  reject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const reviewerMembershipId = req.context?.membershipId;
      const id = req.params.id as string;

      if (!reviewerMembershipId) {
        throw AppError.forbidden('Active reviewer membership required', 'MEMBERSHIP_REQUIRED');
      }

      const body = (req.body || {}) as ReviewCorrectionRequestInput;
      const result = await correctionService.rejectRequest(
        institutionId,
        id,
        reviewerMembershipId,
        body,
        this.getAuditContext(req)
      );

      res.status(200).json({
        success: true,
        data: result,
        message: 'Attendance correction request rejected',
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };
}

export const correctionController = new CorrectionController();
