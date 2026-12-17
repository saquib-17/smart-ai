import { apiRequest, apiRequestEnvelope, PaginationMeta } from '@/lib/api';

export type MembershipStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';

export interface RoleItem {
  id: string;
  institutionId: string | null;
  code: string;
  name: string;
  description?: string | null;
  scope: 'GLOBAL' | 'INSTITUTION';
  isSystem: boolean;
  _count?: { permissions?: number; memberships?: number };
}

export interface InstitutionMemberItem {
  id: string;
  institutionId: string;
  userId: string;
  roleId: string;
  memberNumber?: string | null;
  status: MembershipStatus;
  joinedAt?: string | null;
  createdAt: string;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    phone?: string | null;
    status: string;
  };
  role: {
    id: string;
    code: string;
    name: string;
    scope: string;
  };
}

export interface InstitutionUserListItem {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  status: string;
  membership?: {
    id: string;
    memberNumber?: string | null;
    status: MembershipStatus;
    role?: { id: string; code: string; name: string };
  };
}

export const membershipsService = {
  async listRoles(): Promise<RoleItem[]> {
    return apiRequest<RoleItem[]>('/roles');
  },

  async listUsers(params: {
    page?: number;
    limit?: number;
    search?: string;
    roleCode?: string;
    status?: MembershipStatus;
  } = {}): Promise<{ items: InstitutionUserListItem[]; pagination: PaginationMeta }> {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.search?.trim()) q.set('search', params.search.trim());
    if (params.roleCode) q.set('roleCode', params.roleCode);
    if (params.status) q.set('status', params.status);

    const qs = q.toString();
    const res = await apiRequestEnvelope<InstitutionUserListItem[]>(`/users${qs ? `?${qs}` : ''}`);
    return {
      items: res.data || [],
      pagination: res.pagination || {
        page: params.page || 1,
        limit: params.limit || 20,
        total: (res.data || []).length,
        totalPages: 1,
      },
    };
  },

  async listMemberships(params: {
    page?: number;
    limit?: number;
    search?: string;
    roleId?: string;
    status?: MembershipStatus;
  } = {}): Promise<{ items: InstitutionMemberItem[]; pagination: PaginationMeta }> {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.search?.trim()) q.set('search', params.search.trim());
    if (params.roleId) q.set('roleId', params.roleId);
    if (params.status) q.set('status', params.status);

    const qs = q.toString();
    const res = await apiRequestEnvelope<InstitutionMemberItem[]>(`/memberships${qs ? `?${qs}` : ''}`);
    return {
      items: res.data || [],
      pagination: res.pagination || {
        page: params.page || 1,
        limit: params.limit || 20,
        total: (res.data || []).length,
        totalPages: 1,
      },
    };
  },

  async createMembership(payload: {
    email?: string;
    userId?: string;
    roleId: string;
    memberNumber?: string;
    status?: MembershipStatus;
  }): Promise<InstitutionMemberItem> {
    return apiRequest<InstitutionMemberItem>('/memberships', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async registerAndAddMember(payload: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string;
    roleId: string;
    memberNumber?: string;
  }): Promise<InstitutionMemberItem> {
    const createdUser = await apiRequest<{ id: string }>('/auth/register', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({
        email: payload.email,
        password: payload.password,
        firstName: payload.firstName,
        lastName: payload.lastName,
        ...(payload.phone ? { phone: payload.phone } : {}),
      }),
    });

    return this.createMembership({
      userId: createdUser.id,
      roleId: payload.roleId,
      ...(payload.memberNumber ? { memberNumber: payload.memberNumber } : {}),
      status: 'ACTIVE',
    });
  },

  async activate(id: string): Promise<InstitutionMemberItem> {
    return apiRequest<InstitutionMemberItem>(`/memberships/${id}/activate`, { method: 'POST' });
  },

  async suspend(id: string, reason?: string): Promise<InstitutionMemberItem> {
    return apiRequest<InstitutionMemberItem>(`/memberships/${id}/suspend`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    });
  },

  async reactivate(id: string): Promise<InstitutionMemberItem> {
    return apiRequest<InstitutionMemberItem>(`/memberships/${id}/reactivate`, { method: 'POST' });
  },

  async changeRole(id: string, roleId: string): Promise<InstitutionMemberItem> {
    return apiRequest<InstitutionMemberItem>(`/memberships/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ roleId }),
    });
  },
};
