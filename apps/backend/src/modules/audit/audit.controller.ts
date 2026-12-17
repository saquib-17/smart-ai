import { Request, Response, NextFunction } from 'express';
import { auditService } from './audit.service';
import { AuditLogQuery } from './audit.validation';

export class AuditController {
  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const isSuperAdmin = Boolean(req.user?.isSuperAdmin || req.context?.isSuperAdmin);
      const institutionId = req.institutionId || null;
      const query = req.query as unknown as AuditLogQuery;

      const result = await auditService.listLogs(institutionId, query, isSuperAdmin);

      res.status(200).json({
        success: true,
        data: result.logs,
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

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const isSuperAdmin = Boolean(req.user?.isSuperAdmin || req.context?.isSuperAdmin);
      const institutionId = req.institutionId || null;
      const id = req.params.id as string;

      const log = await auditService.getLogById(institutionId, id, isSuperAdmin);

      res.status(200).json({
        success: true,
        data: log,
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };
}

export const auditController = new AuditController();
