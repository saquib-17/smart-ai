import { SessionStatus, AttendanceStatus, AttendanceMethod, AttendanceVerificationStatus } from '@prisma/client';

export interface PaginationQuery {
  page?: number;
  limit?: number;
  search?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AttendanceSessionFilterQuery extends PaginationQuery {
  subjectOfferingId?: string;
  teacherAssignmentId?: string;
  teacherMembershipId?: string;
  classSectionId?: string;
  classroomId?: string;
  status?: SessionStatus;
  startDate?: string;
  endDate?: string;
}

export interface AttendanceRecordFilterQuery extends PaginationQuery {
  attendanceSessionId?: string;
  studentEnrollmentId?: string;
  studentMembershipId?: string;
  subjectOfferingId?: string;
  classSectionId?: string;
  status?: AttendanceStatus;
  attendanceMethod?: AttendanceMethod;
  verificationStatus?: AttendanceVerificationStatus;
  startDate?: string;
  endDate?: string;
}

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
