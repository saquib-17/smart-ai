import { Request, Response, NextFunction } from 'express';
import { userService } from './user.service';
import { userQuerySchema, updateUserProfileSchema, userIdParamSchema } from './user.validation';
import { AdminUserContext } from '../institutions/institution.service';

export class UserController {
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

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = userQuerySchema.parse(req.query);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await userService.listInstitutionUsers(institutionId, query, context);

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
      const { id } = userIdParamSchema.parse(req.params);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await userService.getUserDetails(id, institutionId, context);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  getMemberships = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = userIdParamSchema.parse(req.params);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await userService.getUserMemberships(id, institutionId, context);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  updateProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = userIdParamSchema.parse(req.params);
      const parsedBody = updateUserProfileSchema.parse(req.body);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await userService.updateUserProfile(id, parsedBody, institutionId, context);

      res.status(200).json({
        success: true,
        message: 'User profile updated successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}

export const userController = new UserController();
