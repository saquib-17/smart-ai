import { attendanceRecordRepository, AttendanceRecordRepository } from './attendance-record.repository';
import {
  MarkAttendanceDto,
  MarkManualAttendanceDto,
  AttendanceRecordQueryDto,
} from './attendance-record.validation';
import { attendanceSessionRepository } from '../sessions/attendance-session.repository';
import { studentEnrollmentRepository } from '../../academic-relationships/student-enrollments/student-enrollment.repository';
import { subjectOfferingRepository } from '../../academic-relationships/subject-offerings/subject-offering.repository';
import { classSectionRepository } from '../../academic/class-sections/class-section.repository';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../middleware/error-handler';
import {
  SessionStatus,
  EnrollmentStatus,
  AttendanceMethod,
  AttendanceVerificationStatus,
  AuditAction,
} from '@prisma/client';
import { AuditContext } from '../sessions/attendance-session.service';
import { attendanceVerifierService, VerifierContext } from '../verification/orchestration/attendance-verifier.service';

export class AttendanceRecordService {
  constructor(private repo: AttendanceRecordRepository = attendanceRecordRepository) {}

  async markAttendance(
    institutionId: string,
    data: MarkAttendanceDto,
    _context?: AuditContext,
    userContext?: VerifierContext
  ) {
    return attendanceVerifierService.verifyAndMarkAttendance(institutionId, data, userContext);
  }

  async markManualAttendance(
    institutionId: string,
    data: MarkManualAttendanceDto,
    context?: AuditContext
  ) {
    // 1. Verify session exists in this institution
    const session = await attendanceSessionRepository.findById(institutionId, data.attendanceSessionId);
    if (!session) {
      throw AppError.notFound('Attendance session not found in this institution', 'SESSION_NOT_FOUND');
    }

    // 2. Allow manual marking only on ACTIVE or COMPLETED sessions
    if (
      session.status !== SessionStatus.ACTIVE &&
      session.status !== SessionStatus.COMPLETED
    ) {
      throw AppError.badRequest(
        `Cannot mark manual attendance for a session with status ${session.status}`,
        'INVALID_SESSION_STATUS'
      );
    }

    // 3. Verify student enrollment exists
    const enrollment = await studentEnrollmentRepository.findById(institutionId, data.studentEnrollmentId);
    if (!enrollment) {
      throw AppError.notFound(
        'Student enrollment not found in this institution',
        'ENROLLMENT_NOT_FOUND'
      );
    }

    if (enrollment.status !== EnrollmentStatus.ACTIVE) {
      throw AppError.badRequest(
        `Cannot record attendance for a student with enrollment status ${enrollment.status}`,
        'ENROLLMENT_NOT_ACTIVE'
      );
    }

    // 4. Enforce section alignment
    const offeringSectionId = session.subjectOffering?.classSection?.id;
    if (offeringSectionId && enrollment.classSectionId !== offeringSectionId) {
      throw AppError.badRequest(
        'Student enrollment class section does not match session offering class section',
        'SECTION_MISMATCH'
      );
    }

    // 5. Check if record already exists (override vs create)
    const existing = await this.repo.findBySessionAndEnrollment(
      institutionId,
      data.attendanceSessionId,
      data.studentEnrollmentId
    );

    if (existing) {
      // OVERRIDE: Update existing record
      const updated = await this.repo.update(institutionId, existing.id, {
        status: data.status,
        verificationStatus: AttendanceVerificationStatus.VERIFIED,
        isManuallyMarked: true,
        markedByMembershipId: context?.actorMembershipId ?? null,
        correctionReason: data.reason ?? 'Manual attendance override',
      });

      // Audit Log for manual override / correction
      if (context?.actorUserId) {
        await prisma.auditLog.create({
          data: {
            institutionId,
            actorUserId: context.actorUserId,
            actorMembershipId: context.actorMembershipId,
            action: AuditAction.ATTENDANCE_CORRECTED,
            entityType: 'attendance_records',
            entityId: existing.id,
            previousState: {
              status: existing.status,
              isManuallyMarked: existing.isManuallyMarked,
              markedByMembershipId: existing.markedByMembershipId,
            },
            newState: {
              status: updated.status,
              isManuallyMarked: true,
              markedByMembershipId: context.actorMembershipId,
              reason: data.reason,
            },
            requestId: context.requestId,
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
          },
        });
      }

      return { record: updated, isNew: false };
    } else {
      // CREATE: New manual record
      try {
        const record = await this.repo.create({
          institutionId,
          attendanceSessionId: data.attendanceSessionId,
          studentEnrollmentId: data.studentEnrollmentId,
          status: data.status,
          attendanceMethod: AttendanceMethod.MANUAL,
          verificationStatus: AttendanceVerificationStatus.VERIFIED,
          checkInAt: data.checkInAt ?? new Date(),
          isManuallyMarked: true,
          markedByMembershipId: context?.actorMembershipId ?? null,
          correctionReason: data.reason ?? 'Manual attendance marking',
        });

        // Audit Log for manual creation
        if (context?.actorUserId) {
          await prisma.auditLog.create({
            data: {
              institutionId,
              actorUserId: context.actorUserId,
              actorMembershipId: context.actorMembershipId,
              action: AuditAction.ATTENDANCE_MARKED,
              entityType: 'attendance_records',
              entityId: record.id,
              newState: {
                status: record.status,
                isManuallyMarked: true,
                markedByMembershipId: context.actorMembershipId,
                reason: data.reason,
              },
              requestId: context.requestId,
              ipAddress: context.ipAddress,
              userAgent: context.userAgent,
            },
          });
        }

        return { record, isNew: true };
      } catch (err: any) {
        if (err.code === 'P2002') {
          throw AppError.conflict(
            'Attendance has already been recorded for this student in this session',
            'ATTENDANCE_ALREADY_RECORDED'
          );
        }
        throw err;
      }
    }
  }

  async getRecordById(institutionId: string, id: string) {
    const record = await this.repo.findById(institutionId, id);
    if (!record) {
      throw AppError.notFound('Attendance record not found', 'RECORD_NOT_FOUND');
    }
    return record;
  }

  async listRecords(institutionId: string, query: AttendanceRecordQueryDto) {
    return this.repo.list(institutionId, query);
  }

  async getRecordsBySession(institutionId: string, attendanceSessionId: string) {
    const session = await attendanceSessionRepository.findById(institutionId, attendanceSessionId);
    if (!session) {
      throw AppError.notFound('Attendance session not found in this institution', 'SESSION_NOT_FOUND');
    }
    return this.repo.findBySession(institutionId, attendanceSessionId);
  }

  async getStudentHistory(institutionId: string, studentMembershipId: string) {
    const membership = await prisma.institutionMembership.findFirst({
      where: {
        id: studentMembershipId,
        institutionId,
      },
    });
    if (!membership) {
      throw AppError.notFound('Student membership not found in this institution', 'MEMBERSHIP_NOT_FOUND');
    }
    return this.repo.findByStudent(institutionId, studentMembershipId);
  }

  async getRecordsByOffering(institutionId: string, subjectOfferingId: string) {
    const offering = await subjectOfferingRepository.findById(institutionId, subjectOfferingId);
    if (!offering) {
      throw AppError.notFound('Subject offering not found in this institution', 'OFFERING_NOT_FOUND');
    }
    return this.repo.findByOffering(institutionId, subjectOfferingId);
  }

  async getClassWiseAttendance(institutionId: string, classSectionId: string) {
    const section = await classSectionRepository.findById(institutionId, classSectionId);
    if (!section) {
      throw AppError.notFound('Class section not found in this institution', 'SECTION_NOT_FOUND');
    }
    return this.repo.findBySection(institutionId, classSectionId);
  }
}

export const attendanceRecordService = new AttendanceRecordService();
