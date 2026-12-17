import { Router } from 'express';
import { notificationController } from './notification.controller';
import { authenticate } from '../../middleware/authenticate';
import { requireInstitutionMembership } from '../../middleware/authorize';
import { validateQuery, validateParams } from '../../middleware/validate';
import { notificationQuerySchema, notificationIdParamSchema } from './notification.validation';

const router = Router();

// Base middleware: All notification endpoints require authenticated user with active institution membership
router.use(authenticate, requireInstitutionMembership);

// List notifications for current user
router.get('/', validateQuery(notificationQuerySchema), notificationController.list);

// Unread count
router.get('/unread-count', notificationController.getUnreadCount);

// Mark all as read (support both PATCH and POST for client flexibility)
router.patch('/read-all', notificationController.markAllRead);
router.post('/read-all', notificationController.markAllRead);

// Single notification operations
router.get('/:id', validateParams(notificationIdParamSchema), notificationController.getById);
router.patch('/:id/read', validateParams(notificationIdParamSchema), notificationController.markRead);
router.delete('/:id', validateParams(notificationIdParamSchema), notificationController.delete);

export const notificationRoutes = router;
