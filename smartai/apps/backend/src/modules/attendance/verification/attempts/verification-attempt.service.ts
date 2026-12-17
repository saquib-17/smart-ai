import {
  VerificationAttemptRepository,
  verificationAttemptRepository,
} from './verification-attempt.repository';
import { VerificationAttemptQueryDto } from './verification-attempt.validation';
import { studentEnrollmentRepository } from '../../../academic-relationships/student-enrollments/student-enrollment.repository';
import { AppError } from '../../../../middleware/error-handler';

export interface UserContext {
  membershipId?: string;
  roleCode?: string;
  permissions?: string[];
  isSuperAdmin?: boolean;
}

export class VerificationAttemptService {
  constructor(private repo: VerificationAttemptRepository = verificationAttemptRepository) {}

  async getById(institutionId: string, id: string, context?: UserContext) {
    const attempt = await this.repo.findById(institutionId, id);
    if (!attempt) {
      throw AppError.notFound('Verification attempt not found', 'ATTEMPT_NOT_FOUND');
    }

    // If user has ATTENDANCE_READ_OWN without ATTENDANCE_READ_ALL, verify ownership
    if (
      context &&
      !context.isSuperAdmin &&
      !context.permissions?.includes('ATTENDANCE_READ_ALL') &&
      context.permissions?.includes('ATTENDANCE_READ_OWN')
    ) {
      if (attempt.studentEnrollment.studentMembership.id !== context.membershipId) {
        throw AppError.forbidden('You can only view your own verification attempts', 'ACCESS_DENIED');
      }
    }

    return attempt;
  }

  async list(institutionId: string, query: VerificationAttemptQueryDto, context?: UserContext) {
    // If student only has READ_OWN, constrain to student enrollments
    if (
      context &&
      !context.isSuperAdmin &&
      !context.permissions?.includes('ATTENDANCE_READ_ALL') &&
      context.permissions?.includes('ATTENDANCE_READ_OWN') &&
      context.membershipId
    ) {
      const studentEnrollments = await studentEnrollmentRepository.list(institutionId, {
        page: 1,
        limit: 100,
        studentMembershipId: context.membershipId,
      });

      const allowedEnrollmentIds = studentEnrollments.data.map((e) => e.id);
      if (query.studentEnrollmentId && !allowedEnrollmentIds.includes(query.studentEnrollmentId)) {
        throw AppError.forbidden('You can only view your own verification attempts', 'ACCESS_DENIED');
      }

      if (!query.studentEnrollmentId) {
        // Filter by first enrollment or return empty if none
        if (allowedEnrollmentIds.length === 0) {
          return { data: [], total: 0, page: query.page ?? 1, limit: query.limit ?? 20, totalPages: 0 };
        }
      }
    }

    return this.repo.list(institutionId, {
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      attendanceSessionId: query.attendanceSessionId,
      studentEnrollmentId: query.studentEnrollmentId,
      attendanceRecordId: query.attendanceRecordId,
      verificationMethod: query.verificationMethod,
      result: query.result,
      startDate: query.startDate,
      endDate: query.endDate,
    });
  }

  async listBySession(institutionId: string, sessionId: string, query: VerificationAttemptQueryDto) {
    return this.repo.list(institutionId, {
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      attendanceSessionId: sessionId,
      verificationMethod: query.verificationMethod,
      result: query.result,
    });
  }

  async listByStudent(
    institutionId: string,
    studentMembershipId: string,
    query: VerificationAttemptQueryDto,
    context?: UserContext
  ) {
    // Self-ownership check for students
    if (
      context &&
      !context.isSuperAdmin &&
      !context.permissions?.includes('ATTENDANCE_READ_ALL') &&
      context.membershipId !== studentMembershipId
    ) {
      throw AppError.forbidden('You can only view your own verification attempts', 'ACCESS_DENIED');
    }

    const studentEnrollments = await studentEnrollmentRepository.list(institutionId, {
      page: 1,
      limit: 100,
      studentMembershipId,
    });

    const enrollmentIds = studentEnrollments.data.map((e) => e.id);
    if (enrollmentIds.length === 0) {
      return { data: [], total: 0, page: query.page ?? 1, limit: query.limit ?? 20, totalPages: 0 };
    }

    // Query attempts for these enrollments
    return this.repo.list(institutionId, {
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      studentEnrollmentId: query.studentEnrollmentId ?? enrollmentIds[0],
      verificationMethod: query.verificationMethod,
      result: query.result,
    });
  }
}

export const verificationAttemptService = new VerificationAttemptService();
