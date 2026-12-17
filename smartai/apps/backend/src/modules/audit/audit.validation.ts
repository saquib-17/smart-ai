import { z } from 'zod';
import { AuditAction } from '@prisma/client';

export const auditLogQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  actorUserId: z.string().uuid().optional(),
  actorMembershipId: z.string().uuid().optional(),
  action: z.nativeEnum(AuditAction).optional(),
  entityType: z.string().max(64).optional(),
  entityId: z.string().max(128).optional(),
  requestId: z.string().max(128).optional(),
  startDate: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)).optional(),
  endDate: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)).optional(),
});

export const auditLogIdParamSchema = z.object({
  id: z.string().uuid({ message: 'Invalid audit log ID format (UUID required)' }),
});

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
