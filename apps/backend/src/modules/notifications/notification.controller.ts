import { Request, Response, NextFunction } from 'express';
import { notificationService } from './notification.service';
import { AppError } from '../../middleware/error-handler';
import { NotificationQuery } from './notification.validation';

export class NotificationController {
  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const membershipId = req.context?.membershipId;

      if (!membershipId) {
        throw AppError.forbidden('User has no active membership in this institution', 'MEMBERSHIP_REQUIRED');
      }

      const query = req.query as unknown as NotificationQuery;
      const result = await notificationService.listUserNotifications(institutionId, membershipId, query);

      res.status(200).json({
        success: true,
        data: result.notifications,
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
      const institutionId = req.institutionId!;
      const membershipId = req.context?.membershipId;
      const id = req.params.id as string;

      if (!membershipId) {
        throw AppError.forbidden('User has no active membership in this institution', 'MEMBERSHIP_REQUIRED');
      }

      const notification = await notificationService.getNotificationById(institutionId, id, membershipId);

      res.status(200).json({
        success: true,
        data: notification,
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };

  getUnreadCount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const membershipId = req.context?.membershipId;

      if (!membershipId) {
        throw AppError.forbidden('User has no active membership in this institution', 'MEMBERSHIP_REQUIRED');
      }

      const unreadCount = await notificationService.getUnreadCount(institutionId, membershipId);

      res.status(200).json({
        success: true,
        data: { unreadCount },
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };

  markRead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const membershipId = req.context?.membershipId;
      const id = req.params.id as string;

      if (!membershipId) {
        throw AppError.forbidden('User has no active membership in this institution', 'MEMBERSHIP_REQUIRED');
      }

      const updated = await notificationService.markAsRead(institutionId, id, membershipId);

      res.status(200).json({
        success: true,
        data: updated,
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };

  markAllRead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const membershipId = req.context?.membershipId;

      if (!membershipId) {
        throw AppError.forbidden('User has no active membership in this institution', 'MEMBERSHIP_REQUIRED');
      }

      const result = await notificationService.markAllAsRead(institutionId, membershipId);

      res.status(200).json({
        success: true,
        data: result,
        message: `Marked ${result.count} notification(s) as read`,
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.institutionId!;
      const membershipId = req.context?.membershipId;
      const id = req.params.id as string;

      if (!membershipId) {
        throw AppError.forbidden('User has no active membership in this institution', 'MEMBERSHIP_REQUIRED');
      }

      await notificationService.deleteNotification(institutionId, id, membershipId);

      res.status(200).json({
        success: true,
        message: 'Notification deleted successfully',
        requestId: req.context?.requestId,
      });
    } catch (err) {
      next(err);
    }
  };
}

export const notificationController = new NotificationController();
