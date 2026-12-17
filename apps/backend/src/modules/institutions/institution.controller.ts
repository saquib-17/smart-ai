import { Request, Response, NextFunction } from 'express';
import { institutionService, AdminUserContext } from './institution.service';
import {
  createInstitutionSchema,
  updateInstitutionSchema,
  institutionQuerySchema,
  institutionStatusSchema,
  institutionIdParamSchema,
} from './institution.validation';

export class InstitutionController {
  private getContext(req: Request): AdminUserContext {
    return {
      userId: req.user?.sub || 'system',
      membershipId: req.context?.membershipId,
      institutionId: req.institutionId || req.context?.institutionId,
      roleCode: req.context?.roleCode,
      permissions: req.context?.permissions,
      isSuperAdmin: req.user?.isSuperAdmin || req.context?.isSuperAdmin || false,
      requestId: req.context?.requestId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };
  }

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsedBody = createInstitutionSchema.parse(req.body);
      const context = this.getContext(req);
      const result = await institutionService.createInstitution(parsedBody, context);

      res.status(201).json({
        success: true,
        message: 'Institution created successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = institutionQuerySchema.parse(req.query);
      const context = this.getContext(req);
      const result = await institutionService.listInstitutions(query, context);

      res.status(200).json({
        success: true,
        data: result.items,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = institutionIdParamSchema.parse(req.params);
      const context = this.getContext(req);
      const result = await institutionService.getInstitution(id, context);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = institutionIdParamSchema.parse(req.params);
      const parsedBody = updateInstitutionSchema.parse(req.body);
      const context = this.getContext(req);
      const result = await institutionService.updateInstitution(id, parsedBody, context);

      res.status(200).json({
        success: true,
        message: 'Institution updated successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  setStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = institutionIdParamSchema.parse(req.params);
      const { isActive, reason } = institutionStatusSchema.parse(req.body);
      const context = this.getContext(req);
      const result = await institutionService.setInstitutionStatus(id, isActive, reason, context);

      res.status(200).json({
        success: true,
        message: `Institution ${isActive ? 'activated' : 'suspended'} successfully`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  getStats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = institutionIdParamSchema.parse(req.params);
      const context = this.getContext(req);
      const result = await institutionService.getInstitutionStats(id, context);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}

export const institutionController = new InstitutionController();
