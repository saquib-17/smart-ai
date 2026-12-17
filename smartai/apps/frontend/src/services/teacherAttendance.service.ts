import { apiRequest, apiRequestEnvelope, PaginationMeta } from '@/lib/api';
import { AttendanceSessionItem, SessionStatus } from '@/services/analytics.service';

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED';
export type AttendanceMethod = 'FACE_GPS' | 'DYNAMIC_QR' | 'MANUAL';
export type AttendanceVerificationStatus = 'VERIFIED' | 'PENDING' | 'FAILED' | 'OVERRIDDEN';

export interface TeacherSessionDetail extends AttendanceSessionItem {
  geofenceLatitude?: number | null;
  geofenceLongitude?: number | null;
  geofenceRadius?: number | null;
  allowedAttendanceMethods?: AttendanceMethod[];
  teacherAssignment?: {
    id: string;
    isPrimary: boolean;
    teacherMembership?: {
      id: string;
      user?: { id: string; firstName: string; lastName: string; email: string };
    };
  };
}

export interface AttendanceRecordItem {
  id: string;
  institutionId: string;
  attendanceSessionId: string;
  studentEnrollmentId: string;
  status: AttendanceStatus;
  attendanceMethod: AttendanceMethod;
  verificationStatus: AttendanceVerificationStatus;
  checkInAt: string | null;
  remarks?: string | null;
  distanceFromClassroom?: number | null;
  faceConfidenceScore?: number | null;
  studentEnrollment?: {
    id: string;
    rollNumber: string;
    studentMembership?: {
      id: string;
      memberNumber?: string | null;
      user?: { id: string; firstName: string; lastName: string; email: string };
    };
  };
  attendanceSession?: {
    id: string;
    title: string;
    sessionDate: string;
  };
}

export interface QrChallengeResponse {
  id: string;
  institutionId: string;
  attendanceSessionId: string;
  nonce: string;
  expiresAt: string;
  issuedAt: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'CONSUMED';
}

export interface CreateAttendanceSessionPayload {
  subjectOfferingId: string;
  teacherAssignmentId: string;
  classroomId?: string | null;
  title: string;
  description?: string | null;
  sessionDate: string;
  scheduledStart: string;
  scheduledEnd: string;
  status?: SessionStatus;
  allowedAttendanceMethods?: AttendanceMethod[];
  geofenceLatitude?: number;
  geofenceLongitude?: number;
  geofenceRadius?: number;
  qrEnabled?: boolean;
  faceVerificationEnabled?: boolean;
  gpsVerificationEnabled?: boolean;
  manualAttendanceEnabled?: boolean;
}

export const teacherAttendanceService = {
  async listSessionsByTeacher(teacherMembershipId: string): Promise<TeacherSessionDetail[]> {
    return apiRequest<TeacherSessionDetail[]>(`/attendance-sessions/teacher/${teacherMembershipId}`);
  },

  async listSessions(params: {
    page?: number;
    limit?: number;
    teacherMembershipId?: string;
    subjectOfferingId?: string;
    status?: SessionStatus;
    search?: string;
  } = {}): Promise<{ items: TeacherSessionDetail[]; pagination: PaginationMeta }> {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.teacherMembershipId) q.set('teacherMembershipId', params.teacherMembershipId);
    if (params.subjectOfferingId) q.set('subjectOfferingId', params.subjectOfferingId);
    if (params.status) q.set('status', params.status);
    if (params.search?.trim()) q.set('search', params.search.trim());

    const qs = q.toString();
    const res = await apiRequestEnvelope<TeacherSessionDetail[]>(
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

  async createSession(payload: CreateAttendanceSessionPayload): Promise<TeacherSessionDetail> {
    return apiRequest<TeacherSessionDetail>('/attendance-sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async startSession(id: string): Promise<TeacherSessionDetail> {
    return apiRequest<TeacherSessionDetail>(`/attendance-sessions/${id}/start`, {
      method: 'POST',
    });
  },

  async closeSession(id: string): Promise<TeacherSessionDetail> {
    return apiRequest<TeacherSessionDetail>(`/attendance-sessions/${id}/close`, {
      method: 'POST',
    });
  },

  async cancelSession(id: string): Promise<TeacherSessionDetail> {
    return apiRequest<TeacherSessionDetail>(`/attendance-sessions/${id}/cancel`, {
      method: 'POST',
    });
  },

  // Dynamic QR Challenges
  async generateQrChallenge(
    attendanceSessionId: string,
    validitySeconds = 60
  ): Promise<QrChallengeResponse> {
    return apiRequest<QrChallengeResponse>('/qr-challenges/generate', {
      method: 'POST',
      body: JSON.stringify({ attendanceSessionId, validitySeconds }),
    });
  },

  async revokeQrChallenge(challengeId: string, reason?: string): Promise<QrChallengeResponse> {
    return apiRequest<QrChallengeResponse>(`/qr-challenges/${challengeId}/revoke`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    });
  },

  // Attendance Records & Manual Overrides
  async getRecordsBySession(sessionId: string): Promise<AttendanceRecordItem[]> {
    return apiRequest<AttendanceRecordItem[]>(`/attendance-records/session/${sessionId}`);
  },

  async listRecords(params: {
    page?: number;
    limit?: number;
    attendanceSessionId?: string;
    subjectOfferingId?: string;
    classSectionId?: string;
    status?: AttendanceStatus;
  } = {}): Promise<{ items: AttendanceRecordItem[]; pagination: PaginationMeta }> {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.attendanceSessionId) q.set('attendanceSessionId', params.attendanceSessionId);
    if (params.subjectOfferingId) q.set('subjectOfferingId', params.subjectOfferingId);
    if (params.classSectionId) q.set('classSectionId', params.classSectionId);
    if (params.status) q.set('status', params.status);

    const qs = q.toString();
    const res = await apiRequestEnvelope<AttendanceRecordItem[]>(
      `/attendance-records${qs ? `?${qs}` : ''}`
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

  async markManualAttendance(payload: {
    attendanceSessionId: string;
    studentEnrollmentId: string;
    status: AttendanceStatus;
    reason?: string;
  }): Promise<AttendanceRecordItem> {
    return apiRequest<AttendanceRecordItem>('/attendance-records/manual', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
