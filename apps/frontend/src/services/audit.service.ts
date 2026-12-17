import { apiRequest, apiRequestEnvelope, PaginationMeta } from '@/lib/api';

export type AuditActionType =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'LOGIN'
  | 'LOGOUT'
  | 'ATTENDANCE_MARKED'
  | 'ATTENDANCE_CORRECTED'
  | 'CONSENT_GRANTED'
  | 'CONSENT_WITHDRAWN'
  | 'ROLE_CHANGED'
  | 'INSTITUTION_SETTINGS_CHANGED'
  | 'SECURITY_EVENT';

export interface AuditLogItem {
  id: string;
  institutionId: string | null;
  actorUserId: string;
  actorMembershipId: string | null;
  action: AuditActionType;
  entityType: string;
  entityId: string | null;
  previousState: unknown;
  newState: unknown;
  requestId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  actorUser?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
  actorMembership?: {
    id: string;
    memberNumber: string | null;
    role?: {
      id: string;
      code: string;
      name: string;
    } | null;
  } | null;
}

export interface ListAuditLogsParams {
  institutionId: string;
  page?: number;
  limit?: number;
  action?: AuditActionType;
  entityType?: string;
  requestId?: string;
  startDate?: string;
  endDate?: string;
}

export const auditService = {
  async list(
    params: ListAuditLogsParams
  ): Promise<{ items: AuditLogItem[]; pagination: PaginationMeta }> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    if (params.action) query.set('action', params.action);
    if (params.entityType?.trim()) query.set('entityType', params.entityType.trim());
    if (params.requestId?.trim()) query.set('requestId', params.requestId.trim());
    if (params.startDate) query.set('startDate', params.startDate);
    if (params.endDate) query.set('endDate', params.endDate);

    const qs = query.toString();
    const res = await apiRequestEnvelope<AuditLogItem[]>(
      `/audit-logs${qs ? `?${qs}` : ''}`,
      { institutionId: params.institutionId }
    );

    return {
      items: res.data || [],
      pagination: res.pagination || {
        total: (res.data || []).length,
        page: params.page || 1,
        limit: params.limit || 20,
        totalPages: 1,
      },
    };
  },

  async getById(id: string, institutionId: string): Promise<AuditLogItem> {
    return apiRequest<AuditLogItem>(`/audit-logs/${id}`, {
      institutionId,
    });
  },
};
