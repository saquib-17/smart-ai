import { apiRequest, apiRequestEnvelope, PaginationMeta } from '@/lib/api';
import {
  AttendanceRecordItem,
  AttendanceMethod,
  AttendanceStatus,
  TeacherSessionDetail,
} from '@/services/teacherAttendance.service';

export interface StudentAttendanceSummary {
  studentMembershipId: string;
  studentName: string;
  memberNumber: string;
  totalSessions: number;
  attendedSessions: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  overallPercentage: number;
}

export interface StudentSubjectAttendance {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  subjectOfferingId: string;
  totalSessions: number;
  attendedSessions: number;
  percentage: number;
}

export interface VerificationAttemptItem {
  id: string;
  attendanceSessionId: string;
  studentMembershipId: string;
  method: 'FACE_RECOGNITION' | 'GPS_GEOFENCE' | 'QR_CHALLENGE' | 'MANUAL_OVERRIDE';
  result: 'SUCCESS' | 'FAILED' | 'SKIPPED';
  failureReason?: string | null;
  confidenceScore?: number | null;
  distanceMeters?: number | null;
  attemptedAt: string;
}

export interface MarkStudentAttendancePayload {
  attendanceSessionId: string;
  studentEnrollmentId: string;
  status?: AttendanceStatus;
  attendanceMethod: AttendanceMethod;
  qrNonce?: string;
  coordinates?: {
    latitude: number;
    longitude: number;
  };
  faceImageBase64?: string;
}

export const studentAttendanceService = {
  async getOverallAnalytics(studentMembershipId: string): Promise<StudentAttendanceSummary> {
    return apiRequest<StudentAttendanceSummary>(
      `/attendance-analytics/student/${studentMembershipId}/overall`
    );
  },

  async getSubjectAnalytics(studentMembershipId: string): Promise<StudentSubjectAttendance[]> {
    return apiRequest<StudentSubjectAttendance[]>(
      `/attendance-analytics/student/${studentMembershipId}/subjects`
    );
  },

  async listActiveSessions(): Promise<TeacherSessionDetail[]> {
    const res = await apiRequestEnvelope<TeacherSessionDetail[]>(
      '/attendance-sessions?status=ACTIVE&limit=50'
    );
    return res.data || [];
  },

  async getStudentRecords(studentMembershipId: string): Promise<AttendanceRecordItem[]> {
    return apiRequest<AttendanceRecordItem[]>(
      `/attendance-records/student/${studentMembershipId}`
    );
  },

  async getStudentVerificationAttempts(
    studentMembershipId: string,
    page = 1,
    limit = 20
  ): Promise<{ items: VerificationAttemptItem[]; pagination: PaginationMeta }> {
    const res = await apiRequestEnvelope<VerificationAttemptItem[]>(
      `/verification-attempts/student/${studentMembershipId}?page=${page}&limit=${limit}`
    );
    return {
      items: res.data || [],
      pagination: res.pagination || {
        page,
        limit,
        total: (res.data || []).length,
        totalPages: 1,
      },
    };
  },

  async markAttendance(payload: MarkStudentAttendancePayload): Promise<AttendanceRecordItem> {
    return apiRequest<AttendanceRecordItem>('/attendance-records/mark', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
