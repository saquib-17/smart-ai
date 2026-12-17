import { Request, Response, NextFunction } from 'express';
import { membershipService } from './membership.service';
import {
  createMembershipSchema,
  membershipQuerySchema,
  changeMembershipRoleSchema,
  membershipStatusReasonSchema,
  membershipIdParamSchema,
} from './membership.validation';
import { AdminUserContext } from '../institutions/institution.service';

export class MembershipController {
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
      const parsedBody = createMembershipSchema.parse(req.body);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await membershipService.createMembership(institutionId, parsedBody, context);

      res.status(201).json({
        success: true,
        message: 'Membership created successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = membershipQuerySchema.parse(req.query);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await membershipService.listMemberships(institutionId, query, context);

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
      const { id } = membershipIdParamSchema.parse(req.params);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await membershipService.getMembership(institutionId, id, context);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  activate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = membershipIdParamSchema.parse(req.params);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await membershipService.activateMembership(institutionId, id, context);

      res.status(200).json({
        success: true,
        message: 'Membership activated successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  suspend = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = membershipIdParamSchema.parse(req.params);
      const { reason } = membershipStatusReasonSchema.parse(req.body);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await membershipService.suspendMembership(institutionId, id, reason, context);

      res.status(200).json({
        success: true,
        message: 'Membership suspended successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  archive = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = membershipIdParamSchema.parse(req.params);
      const { reason } = membershipStatusReasonSchema.parse(req.body);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await membershipService.archiveMembership(institutionId, id, reason, context);

      res.status(200).json({
        success: true,
        message: 'Membership archived successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  reactivate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = membershipIdParamSchema.parse(req.params);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await membershipService.reactivateMembership(institutionId, id, context);

      res.status(200).json({
        success: true,
        message: 'Membership reactivated successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  changeRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = membershipIdParamSchema.parse(req.params);
      const { roleId } = changeMembershipRoleSchema.parse(req.body);
      const institutionId = req.institutionId || (req.headers['x-institution-id'] as string);
      const context = this.getContext(req);
      const result = await membershipService.changeMembershipRole(institutionId, id, roleId, context);

      res.status(200).json({
        success: true,
        message: 'Membership role updated successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}

export const membershipController = new MembershipController();
