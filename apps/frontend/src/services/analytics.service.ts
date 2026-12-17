import { apiRequest, apiRequestEnvelope, PaginationMeta } from '@/lib/api';

export type SessionStatus = 'SCHEDULED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

export interface AttendanceSessionItem {
  id: string;
  institutionId: string;
  subjectOfferingId: string;
  teacherAssignmentId: string;
  classroomId?: string | null;
  title: string;
  description?: string | null;
  sessionDate: string;
  scheduledStart: string;
  scheduledEnd: string;
  actualStart?: string | null;
  actualEnd?: string | null;
  status: SessionStatus;
  qrEnabled: boolean;
  faceVerificationEnabled: boolean;
  gpsVerificationEnabled: boolean;
  manualAttendanceEnabled: boolean;
  subjectOffering?: {
    id: string;
    code?: string | null;
    subject?: { id: string; name: string; code: string };
    classSection?: { id: string; name: string };
  };
  classroom?: { id: string; name: string; code: string } | null;
}

export interface ClassAttendanceSummary {
  classSectionId: string;
  classSectionName: string;
  totalStudents: number;
  totalSessions: number;
  totalRecords: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  overallPercentage: number;
}

export interface SubjectAttendanceSummary {
  subjectOfferingId: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  classSectionId: string;
  classSectionName: string;
  totalSessions: number;
  totalStudentsEnrolled: number;
  totalAttendanceRecords: number;
  averageAttendancePercentage: number;
}

export interface DateRangeAttendanceItem {
  date: string;
  totalSessions: number;
  totalRecords: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  attendancePercentage: number;
}

export const analyticsService = {
  async listSessions(params: {
    page?: number;
    limit?: number;
    status?: SessionStatus;
    classSectionId?: string;
    subjectOfferingId?: string;
    search?: string;
  } = {}): Promise<{ items: AttendanceSessionItem[]; pagination: PaginationMeta }> {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.status) q.set('status', params.status);
    if (params.classSectionId) q.set('classSectionId', params.classSectionId);
    if (params.subjectOfferingId) q.set('subjectOfferingId', params.subjectOfferingId);
    if (params.search?.trim()) q.set('search', params.search.trim());

    const qs = q.toString();
    const res = await apiRequestEnvelope<AttendanceSessionItem[]>(
      `/attendance-sessions${qs ? `?${qs}` : ''}`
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

  async startSession(id: string): Promise<AttendanceSessionItem> {
    return apiRequest<AttendanceSessionItem>(`/attendance-sessions/${id}/start`, { method: 'POST' });
  },

  async closeSession(id: string): Promise<AttendanceSessionItem> {
    return apiRequest<AttendanceSessionItem>(`/attendance-sessions/${id}/close`, { method: 'POST' });
  },

  async getClassSummary(classSectionId: string): Promise<ClassAttendanceSummary> {
    return apiRequest<ClassAttendanceSummary>(`/attendance-analytics/class/${classSectionId}`);
  },

  async getOfferingSummary(subjectOfferingId: string): Promise<SubjectAttendanceSummary> {
    return apiRequest<SubjectAttendanceSummary>(`/attendance-analytics/offering/${subjectOfferingId}`);
  },

  async getDateRangeReport(params: {
    startDate: string;
    endDate: string;
    classSectionId?: string;
    subjectOfferingId?: string;
  }): Promise<DateRangeAttendanceItem[]> {
    const q = new URLSearchParams({
      startDate: params.startDate,
      endDate: params.endDate,
    });
    if (params.classSectionId) q.set('classSectionId', params.classSectionId);
    if (params.subjectOfferingId) q.set('subjectOfferingId', params.subjectOfferingId);
    return apiRequest<DateRangeAttendanceItem[]>(`/attendance-analytics/date-range?${q.toString()}`);
  },
};
