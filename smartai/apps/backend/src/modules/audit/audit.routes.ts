import { Router } from 'express';
import { auditController } from './audit.controller';
import { authenticate } from '../../middleware/authenticate';
import { requireInstitutionMembership, requirePermission } from '../../middleware/authorize';
import { validateQuery, validateParams } from '../../middleware/validate';
import { auditLogQuerySchema, auditLogIdParamSchema } from './audit.validation';

const router = Router();

// Base middleware: All audit routes require authentication, tenant membership, and AUDIT_LOG_READ permission
router.use(authenticate, requireInstitutionMembership, requirePermission('AUDIT_LOG_READ'));

// List institution audit logs with filtering and pagination
router.get('/', validateQuery(auditLogQuerySchema), auditController.list);

// Get specific audit log entry by ID
router.get('/:id', validateParams(auditLogIdParamSchema), auditController.getById);

export const auditRoutes = router;
