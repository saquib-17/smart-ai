import { apiRequest, apiRequestEnvelope, PaginationMeta } from '@/lib/api';
import { AttendanceStatus } from '@/services/teacherAttendance.service';

export type CorrectionRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface CorrectionRequestItem {
  id: string;
  institutionId: string;
  attendanceRecordId: string;
  studentEnrollmentId: string;
  studentMembershipId: string;
  requestedStatus: AttendanceStatus;
  reason: string;
  status: CorrectionRequestStatus;
  reviewedByMembershipId?: string | null;
  reviewerRemarks?: string | null;
  requestedAt: string;
  reviewedAt?: string | null;
  studentMembership?: {
    id: string;
    memberNumber?: string | null;
    user?: { id: string; firstName: string; lastName: string; email: string };
  };
  studentEnrollment?: {
    id: string;
    rollNumber: string;
  };
  attendanceRecord?: {
    id: string;
    status: AttendanceStatus;
    attendanceSession?: {
      id: string;
      title: string;
      sessionDate: string;
      subjectOffering?: {
        id: string;
        subject?: { id: string; name: string; code: string };
      };
    };
  };
}

export const correctionsService = {
  // Reviewer (Teacher / Admin) endpoints
  async listReviewerRequests(params: {
    page?: number;
    limit?: number;
    status?: CorrectionRequestStatus;
    subjectOfferingId?: string;
  } = {}): Promise<{ items: CorrectionRequestItem[]; pagination: PaginationMeta }> {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.status) q.set('status', params.status);
    if (params.subjectOfferingId) q.set('subjectOfferingId', params.subjectOfferingId);

    const qs = q.toString();
    const res = await apiRequestEnvelope<CorrectionRequestItem[]>(
      `/attendance-corrections${qs ? `?${qs}` : ''}`
    );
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

  async approve(id: string, remarks?: string): Promise<CorrectionRequestItem> {
    return apiRequest<CorrectionRequestItem>(`/attendance-corrections/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(remarks?.trim() ? { remarks: remarks.trim() } : {}),
    });
  },

  async reject(id: string, remarks?: string): Promise<CorrectionRequestItem> {
    return apiRequest<CorrectionRequestItem>(`/attendance-corrections/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify(remarks?.trim() ? { remarks: remarks.trim() } : {}),
    });
  },

  // Student endpoints (also ready for Phase 5)
  async listMyRequests(params: {
    page?: number;
    limit?: number;
    status?: CorrectionRequestStatus;
  } = {}): Promise<{ items: CorrectionRequestItem[]; pagination: PaginationMeta }> {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.status) q.set('status', params.status);

    const qs = q.toString();
    const res = await apiRequestEnvelope<CorrectionRequestItem[]>(
      `/attendance-corrections/my-requests${qs ? `?${qs}` : ''}`
    );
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

  async submit(payload: {
    attendanceRecordId: string;
    requestedStatus: AttendanceStatus;
    reason: string;
  }): Promise<CorrectionRequestItem> {
    return apiRequest<CorrectionRequestItem>('/attendance-corrections', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async cancel(id: string): Promise<CorrectionRequestItem> {
    return apiRequest<CorrectionRequestItem>(`/attendance-corrections/${id}/cancel`, {
      method: 'POST',
    });
  },
};
