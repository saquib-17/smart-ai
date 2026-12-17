import { Request, Response, NextFunction } from 'express';
import { roleService } from './role.service';
import { roleQuerySchema, roleIdParamSchema } from './role.validation';
import { AdminUserContext } from '../institutions/institution.service';

export class RoleController {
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
      const query = roleQuerySchema.parse(req.query);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await roleService.listRoles(institutionId, query, context);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = roleIdParamSchema.parse(req.params);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await roleService.getRole(id, institutionId, context);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  getPermissions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = roleIdParamSchema.parse(req.params);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const role = await roleService.getRole(id, institutionId, context);

      res.status(200).json({
        success: true,
        data: role.permissions,
      });
    } catch (error) {
      next(error);
    }
  };

  listPermissions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const context = this.getContext(req);
      const result = await roleService.listPermissions(context);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}

export const roleController = new RoleController();
