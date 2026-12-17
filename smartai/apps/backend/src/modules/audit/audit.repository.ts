import { Prisma, AuditLog, AuditAction } from '@prisma/client';
import { prisma } from '../../lib/prisma';

export interface CreateAuditLogInput {
  institutionId?: string | null;
  actorUserId: string;
  actorMembershipId?: string | null;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  previousState?: Prisma.InputJsonValue;
  newState?: Prisma.InputJsonValue;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface AuditLogFilterOptions {
  actorUserId?: string;
  actorMembershipId?: string;
  action?: AuditAction;
  entityType?: string;
  entityId?: string;
  requestId?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export class AuditRepository {
  /**
   * Append an audit log entry.
   */
  async create(data: CreateAuditLogInput, tx?: Prisma.TransactionClient): Promise<AuditLog> {
    const client = tx ?? prisma;
    return client.auditLog.create({
      data: {
        institutionId: data.institutionId ?? null,
        actorUserId: data.actorUserId,
        actorMembershipId: data.actorMembershipId ?? null,
        action: data.action,
        entityType: data.entityType,
        entityId: data.entityId ?? null,
        previousState: data.previousState ?? Prisma.JsonNull,
        newState: data.newState ?? Prisma.JsonNull,
        requestId: data.requestId ?? null,
        ipAddress: data.ipAddress ?? null,
        userAgent: data.userAgent ?? null,
      },
    });
  }

  /**
   * Find an audit log by ID, strictly enforcing institution tenancy unless super admin.
   */
  async findById(
    institutionId: string | null,
    id: string,
    isSuperAdmin: boolean = false
  ): Promise<AuditLog | null> {
    return prisma.auditLog.findFirst({
      where: {
        id,
        ...(isSuperAdmin && !institutionId
          ? {} // Super admin global query
          : { institutionId }), // Institution-scoped query
      },
      include: {
        actorUser: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        actorMembership: {
          select: {
            id: true,
            memberNumber: true,
            role: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * List paginated audit logs with dynamic filters.
   */
  async findMany(
    institutionId: string | null,
    filters: AuditLogFilterOptions = {},
    isSuperAdmin: boolean = false
  ): Promise<{ logs: any[]; total: number; page: number; limit: number; totalPages: number }> {
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {
      ...(isSuperAdmin && !institutionId ? {} : { institutionId }),
      ...(filters.actorUserId ? { actorUserId: filters.actorUserId } : {}),
      ...(filters.actorMembershipId ? { actorMembershipId: filters.actorMembershipId } : {}),
      ...(filters.action ? { action: filters.action } : {}),
      ...(filters.entityType ? { entityType: filters.entityType } : {}),
      ...(filters.entityId ? { entityId: filters.entityId } : {}),
      ...(filters.requestId ? { requestId: filters.requestId } : {}),
    };

    if (filters.startDate || filters.endDate) {
      where.createdAt = {};
      if (filters.startDate) {
        where.createdAt.gte = new Date(filters.startDate);
      }
      if (filters.endDate) {
        // If end date is YYYY-MM-DD, set to end of day
        const end = new Date(filters.endDate);
        if (filters.endDate.length === 10) {
          end.setHours(23, 59, 59, 999);
        }
        where.createdAt.lte = end;
      }
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          actorUser: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
          actorMembership: {
            select: {
              id: true,
              memberNumber: true,
              role: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                },
              },
            },
          },
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      logs,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}

export const auditRepository = new AuditRepository();
