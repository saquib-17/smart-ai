import { apiRequest, apiRequestEnvelope, PaginationMeta } from '@/lib/api';

export interface InstitutionSettings {
  default_geofence_radius?: number;
  default_session_duration_minutes?: number;
  attendance_threshold_percentage?: number;
  allowed_methods?: string[];
  [key: string]: unknown;
}

export interface InstitutionItem {
  id: string;
  slug: string;
  name: string;
  code: string;
  emailDomain?: string | null;
  logoUrl?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  timezone: string;
  isActive: boolean;
  settings: InstitutionSettings;
  createdAt: string;
  updatedAt: string;
  _count?: {
    memberships?: number;
    departments?: number;
    programs?: number;
    classSections?: number;
    classrooms?: number;
    subjectOfferings?: number;
    attendanceSessions?: number;
  };
}

export interface InstitutionStats {
  institutionId: string;
  memberships: {
    active: number;
    pending: number;
    suspended: number;
    archived: number;
    total: number;
  };
  academic: {
    departments: number;
    programs: number;
    classSections: number;
    classrooms: number;
    subjectOfferings: number;
  };
  attendance: {
    sessions: number;
    records: number;
  };
}

export interface ListInstitutionsParams {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
}

export interface CreateInstitutionPayload {
  name: string;
  code: string;
  slug?: string;
  emailDomain?: string;
  logoUrl?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  timezone?: string;
  settings?: InstitutionSettings;
}

export interface UpdateInstitutionPayload {
  name?: string;
  emailDomain?: string;
  logoUrl?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  timezone?: string;
  settings?: InstitutionSettings;
}

export const institutionsService = {
  async list(
    params: ListInstitutionsParams = {}
  ): Promise<{ items: InstitutionItem[]; pagination: PaginationMeta }> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.isActive !== undefined) query.set('isActive', String(params.isActive));

    const qs = query.toString();
    const res = await apiRequestEnvelope<InstitutionItem[]>(
      `/institutions${qs ? `?${qs}` : ''}`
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

  async getById(id: string): Promise<InstitutionItem> {
    return apiRequest<InstitutionItem>(`/institutions/${id}`);
  },

  async create(payload: CreateInstitutionPayload): Promise<InstitutionItem> {
    return apiRequest<InstitutionItem>('/institutions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async update(id: string, payload: UpdateInstitutionPayload): Promise<InstitutionItem> {
    return apiRequest<InstitutionItem>(`/institutions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async setStatus(
    id: string,
    isActive: boolean,
    reason?: string
  ): Promise<InstitutionItem> {
    return apiRequest<InstitutionItem>(`/institutions/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive, ...(reason?.trim() ? { reason: reason.trim() } : {}) }),
    });
  },

  async getStats(id: string): Promise<InstitutionStats> {
    return apiRequest<InstitutionStats>(`/institutions/${id}/stats`);
  },
};
