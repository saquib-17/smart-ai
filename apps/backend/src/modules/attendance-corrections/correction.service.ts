import { AttendanceStatus, CorrectionRequestStatus, AuditAction, AttendanceVerificationStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/error-handler';
import { correctionRepository, CorrectionFilterOptions } from './correction.repository';
import { notificationService } from '../notifications/notification.service';
import { auditService } from '../audit/audit.service';
import { CreateCorrectionRequestInput, ReviewCorrectionRequestInput } from './correction.validation';

export interface AuditContext {
  userId?: string;
  membershipId?: string;
  roleCode?: string;
  isSuperAdmin?: boolean;
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
}

export class CorrectionService {
  /**
   * Student submits an attendance correction request for their own attendance record.
   */
  async submitRequest(
    institutionId: string,
    studentMembershipId: string,
    dto: CreateCorrectionRequestInput,
    context?: AuditContext
  ) {
    // 1. Fetch attendance record
    const attendanceRecord = await prisma.attendanceRecord.findFirst({
      where: {
        id: dto.attendanceRecordId,
        institutionId,
      },
      include: {
        studentEnrollment: true,
        attendanceSession: true,
      },
    });

    if (!attendanceRecord) {
      throw AppError.notFound(
        'Referenced attendance record does not exist in this institution',
        'ATTENDANCE_RECORD_NOT_FOUND'
      );
    }

    // 2. Ownership check: Must belong to student's enrollment
    if (attendanceRecord.studentEnrollment.studentMembershipId !== studentMembershipId) {
      throw AppError.forbidden(
        'You can only submit correction requests for your own attendance records',
        'ACCESS_DENIED'
      );
    }

    // 3. Duplicate check: Ensure no active pending request exists for this record
    const existingPending = await correctionRepository.findPendingByRecordId(
      institutionId,
      dto.attendanceRecordId
    );
    if (existingPending) {
      throw AppError.conflict(
        'A pending correction request already exists for this attendance record',
        'PENDING_REQUEST_EXISTS'
      );
    }

    // 4. Create request inside transaction with audit logging
    let createdRequest: any;
    try {
      createdRequest = await prisma.$transaction(async (tx) => {
        const created = await tx.attendanceCorrectionRequest.create({
          data: {
            institutionId,
            attendanceRecordId: dto.attendanceRecordId,
            studentEnrollmentId: attendanceRecord.studentEnrollmentId,
            studentMembershipId,
            requestedStatus: dto.requestedStatus,
            reason: dto.reason,
            status: CorrectionRequestStatus.PENDING,
          },
        });

        // Audit Log for submission
        if (context?.userId) {
          await auditService.log(
            {
              institutionId,
              actorUserId: context.userId,
              actorMembershipId: studentMembershipId,
              action: AuditAction.CREATE,
              entityType: 'attendance_correction_requests',
              entityId: created.id,
              newState: {
                attendanceRecordId: dto.attendanceRecordId,
                requestedStatus: dto.requestedStatus,
                reason: dto.reason,
                status: CorrectionRequestStatus.PENDING,
              },
              requestId: context.requestId,
              ipAddress: context.ipAddress,
              userAgent: context.userAgent,
            },
            tx
          );
        }

        return created;
      });
    } catch (err: any) {
      if (
        err.code === 'P2002' ||
        err.message?.includes('uq_pending_correction_per_record') ||
        err.message?.includes('Unique constraint failed')
      ) {
        throw AppError.conflict(
          'A pending correction request already exists for this attendance record',
          'PENDING_REQUEST_EXISTS'
        );
      }
      throw err;
    }

    // 5. Notify relevant teachers/reviewers asynchronously
    try {
      const teacherAssignments = await prisma.teacherAssignment.findMany({
        where: {
          subjectOfferingId: attendanceRecord.attendanceSession.subjectOfferingId,
          status: 'ACTIVE',
        },
        select: { teacherMembershipId: true },
      });

      const reviewerIds = teacherAssignments.map((ta) => ta.teacherMembershipId);
      if (reviewerIds.length > 0) {
        const student = await prisma.institutionMembership.findUnique({
          where: { id: studentMembershipId },
          include: { user: true },
        });
        const studentName = student?.user
          ? `${student.user.firstName} ${student.user.lastName}`
          : 'A student';

        await notificationService.notifyCorrectionRequested(
          institutionId,
          reviewerIds,
          studentName,
          attendanceRecord.attendanceSession.title,
          createdRequest.id
        );
      }
    } catch (err) {
      console.warn('[CorrectionService] Failed to emit submission notification:', err);
    }

    return createdRequest;
  }

  /**
   * Student lists their own correction requests.
   */
  async listStudentRequests(
    institutionId: string,
    studentMembershipId: string,
    filters: CorrectionFilterOptions
  ) {
    return correctionRepository.findMany(institutionId, {
      ...filters,
      studentMembershipId,
    });
  }

  /**
   * Student retrieves a specific correction request.
   */
  async getStudentRequest(
    institutionId: string,
    id: string,
    studentMembershipId: string
  ) {
    const request = await correctionRepository.findById(institutionId, id);
    if (!request) {
      throw AppError.notFound('Correction request not found', 'CORRECTION_REQUEST_NOT_FOUND');
    }

    if (request.studentMembershipId !== studentMembershipId) {
      throw AppError.forbidden('You can only view your own correction requests', 'ACCESS_DENIED');
    }

    return request;
  }

  /**
   * Reviewer lists pending or filtered correction requests.
   */
  async listReviewerRequests(institutionId: string, filters: CorrectionFilterOptions) {
    return correctionRepository.findMany(institutionId, filters);
  }

  /**
   * Reviewer views details of a correction request.
   */
  async getReviewerRequest(institutionId: string, id: string) {
    const request = await correctionRepository.findById(institutionId, id);
    if (!request) {
      throw AppError.notFound('Correction request not found', 'CORRECTION_REQUEST_NOT_FOUND');
    }
    return request;
  }

  /**
   * Authorized reviewer approves a correction request.
   */
  async approveRequest(
    institutionId: string,
    id: string,
    reviewerMembershipId: string,
    dto: ReviewCorrectionRequestInput,
    context?: AuditContext
  ) {
    let sessionTitle = 'Attendance Session';
    let studentMembershipIdToNotify = '';

    const approvedRequest = await prisma.$transaction(async (tx) => {
      // 1. Lock correction request row FOR UPDATE to prevent concurrent decisions/cancel
      const lockedRequests = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          status: string;
          requested_status: string;
          attendance_record_id: string;
          student_membership_id: string;
          institution_id: string;
          reason: string;
        }>
      >(
        `SELECT id, status, requested_status, attendance_record_id, student_membership_id, institution_id, reason 
         FROM attendance_correction_requests 
         WHERE id = $1::uuid AND institution_id = $2::uuid 
         FOR UPDATE`,
        id,
        institutionId
      );

      const targetRequest = lockedRequests[0];
      if (!targetRequest) {
        throw AppError.notFound('Correction request not found', 'CORRECTION_REQUEST_NOT_FOUND');
      }

      if (targetRequest.status !== CorrectionRequestStatus.PENDING) {
        throw AppError.conflict(
          `Correction request has already been ${targetRequest.status.toLowerCase()} and cannot be modified`,
          'REQUEST_ALREADY_REVIEWED'
        );
      }

      // 2. Prevent self-approval
      if (targetRequest.student_membership_id === reviewerMembershipId) {
        throw AppError.badRequest(
          'Requesting student cannot review or approve their own correction request',
          'SELF_APPROVAL_FORBIDDEN'
        );
      }

      // 3. Lock attendance record FOR UPDATE
      const lockedRecords = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          status: string;
          is_manually_marked: boolean;
          marked_by_membership_id: string | null;
        }>
      >(
        `SELECT id, status, is_manually_marked, marked_by_membership_id 
         FROM attendance_records 
         WHERE id = $1::uuid AND institution_id = $2::uuid 
         FOR UPDATE`,
        targetRequest.attendance_record_id,
        institutionId
      );

      const existingRecord = lockedRecords[0];
      if (!existingRecord) {
        throw AppError.notFound(
          'Associated attendance record not found',
          'ATTENDANCE_RECORD_NOT_FOUND'
        );
      }

      // 4. Update correction request to APPROVED
      const reviewedAt = new Date();
      const updatedRequest = await tx.attendanceCorrectionRequest.update({
        where: { id },
        data: {
          status: CorrectionRequestStatus.APPROVED,
          reviewedByMembershipId: reviewerMembershipId,
          reviewerRemarks: dto.remarks ?? null,
          reviewedAt,
        },
      });

      // 5. Update attendance record with requested status and correction notes
      const updatedAttendanceRecord = await tx.attendanceRecord.update({
        where: { id: targetRequest.attendance_record_id },
        data: {
          status: targetRequest.requested_status as AttendanceStatus,
          verificationStatus: AttendanceVerificationStatus.MANUAL_OVERRIDE,
          isManuallyMarked: true,
          markedByMembershipId: reviewerMembershipId,
          correctionReason: dto.remarks
            ? `Correction Approved: ${dto.remarks}`
            : `Correction Approved: ${targetRequest.reason}`,
        },
        include: {
          attendanceSession: true,
        },
      });

      sessionTitle = updatedAttendanceRecord.attendanceSession.title;
      studentMembershipIdToNotify = targetRequest.student_membership_id;

      // 6. Audit log for attendance record update
      if (context?.userId) {
        await auditService.log(
          {
            institutionId,
            actorUserId: context.userId,
            actorMembershipId: reviewerMembershipId,
            action: AuditAction.ATTENDANCE_CORRECTED,
            entityType: 'attendance_records',
            entityId: existingRecord.id,
            previousState: {
              status: existingRecord.status,
              isManuallyMarked: existingRecord.is_manually_marked,
              markedByMembershipId: existingRecord.marked_by_membership_id,
            },
            newState: {
              status: updatedAttendanceRecord.status,
              isManuallyMarked: true,
              markedByMembershipId: reviewerMembershipId,
              correctionRequestId: id,
              remarks: dto.remarks,
            },
            requestId: context.requestId,
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
          },
          tx
        );

        // Audit log for correction request approval
        await auditService.log(
          {
            institutionId,
            actorUserId: context.userId,
            actorMembershipId: reviewerMembershipId,
            action: AuditAction.UPDATE,
            entityType: 'attendance_correction_requests',
            entityId: id,
            previousState: { status: CorrectionRequestStatus.PENDING },
            newState: {
              status: CorrectionRequestStatus.APPROVED,
              reviewedByMembershipId: reviewerMembershipId,
              reviewerRemarks: dto.remarks,
              reviewedAt,
            },
            requestId: context.requestId,
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
          },
          tx
        );
      }

      return updatedRequest;
    });

    // 7. Post-commit: Notify student of approval
    try {
      await notificationService.notifyCorrectionDecision(
        institutionId,
        studentMembershipIdToNotify,
        'APPROVED',
        sessionTitle,
        dto.remarks,
        id
      );
    } catch (err) {
      console.warn('[CorrectionService] Failed to emit approval notification:', err);
    }

    return approvedRequest;
  }

  /**
   * Authorized reviewer rejects a correction request.
   * Attendance record remains unchanged.
   */
  async rejectRequest(
    institutionId: string,
    id: string,
    reviewerMembershipId: string,
    dto: ReviewCorrectionRequestInput,
    context?: AuditContext
  ) {
    let sessionTitle = 'Attendance Session';
    let studentMembershipIdToNotify = '';

    const rejectedRequest = await prisma.$transaction(async (tx) => {
      // 1. Lock correction request row FOR UPDATE
      const lockedRequests = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          status: string;
          attendance_record_id: string;
          student_membership_id: string;
          institution_id: string;
        }>
      >(
        `SELECT id, status, attendance_record_id, student_membership_id, institution_id 
         FROM attendance_correction_requests 
         WHERE id = $1::uuid AND institution_id = $2::uuid 
         FOR UPDATE`,
        id,
        institutionId
      );

      const targetRequest = lockedRequests[0];
      if (!targetRequest) {
        throw AppError.notFound('Correction request not found', 'CORRECTION_REQUEST_NOT_FOUND');
      }

      if (targetRequest.status !== CorrectionRequestStatus.PENDING) {
        throw AppError.conflict(
          `Correction request has already been ${targetRequest.status.toLowerCase()} and cannot be modified`,
          'REQUEST_ALREADY_REVIEWED'
        );
      }

      // 2. Prevent self-rejection
      if (targetRequest.student_membership_id === reviewerMembershipId) {
        throw AppError.badRequest(
          'Requesting student cannot review their own correction request',
          'SELF_APPROVAL_FORBIDDEN'
        );
      }

      // 3. Update correction request to REJECTED
      const reviewedAt = new Date();
      const updatedRequest = await tx.attendanceCorrectionRequest.update({
        where: { id },
        data: {
          status: CorrectionRequestStatus.REJECTED,
          reviewedByMembershipId: reviewerMembershipId,
          reviewerRemarks: dto.remarks ?? null,
          reviewedAt,
        },
        include: {
          attendanceRecord: {
            include: {
              attendanceSession: true,
            },
          },
        },
      });

      sessionTitle = updatedRequest.attendanceRecord.attendanceSession.title;
      studentMembershipIdToNotify = targetRequest.student_membership_id;

      // 4. Audit log for rejection
      if (context?.userId) {
        await auditService.log(
          {
            institutionId,
            actorUserId: context.userId,
            actorMembershipId: reviewerMembershipId,
            action: AuditAction.UPDATE,
            entityType: 'attendance_correction_requests',
            entityId: id,
            previousState: { status: CorrectionRequestStatus.PENDING },
            newState: {
              status: CorrectionRequestStatus.REJECTED,
              reviewedByMembershipId: reviewerMembershipId,
              reviewerRemarks: dto.remarks,
              reviewedAt,
            },
            requestId: context.requestId,
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
          },
          tx
        );
      }

      return updatedRequest;
    });

    // 5. Post-commit: Notify student of rejection
    try {
      await notificationService.notifyCorrectionDecision(
        institutionId,
        studentMembershipIdToNotify,
        'REJECTED',
        sessionTitle,
        dto.remarks,
        id
      );
    } catch (err) {
      console.warn('[CorrectionService] Failed to emit rejection notification:', err);
    }

    return rejectedRequest;
  }

  /**
   * Student cancels an eligible pending request.
   */
  async cancelRequest(
    institutionId: string,
    id: string,
    studentMembershipId: string,
    context?: AuditContext
  ) {
    return prisma.$transaction(async (tx) => {
      // 1. Lock row FOR UPDATE
      const lockedRequests = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          status: string;
          student_membership_id: string;
          institution_id: string;
        }>
      >(
        `SELECT id, status, student_membership_id, institution_id 
         FROM attendance_correction_requests 
         WHERE id = $1::uuid AND institution_id = $2::uuid 
         FOR UPDATE`,
        id,
        institutionId
      );

      const targetRequest = lockedRequests[0];
      if (!targetRequest) {
        throw AppError.notFound('Correction request not found', 'CORRECTION_REQUEST_NOT_FOUND');
      }

      if (targetRequest.student_membership_id !== studentMembershipId) {
        throw AppError.forbidden('You can only cancel your own correction requests', 'ACCESS_DENIED');
      }

      if (targetRequest.status !== CorrectionRequestStatus.PENDING) {
        throw AppError.conflict(
          `Cannot cancel a correction request that has already been ${targetRequest.status.toLowerCase()}`,
          'CANNOT_CANCEL_REVIEWED_REQUEST'
        );
      }

      // 2. Update to CANCELLED
      const updatedRequest = await tx.attendanceCorrectionRequest.update({
        where: { id },
        data: {
          status: CorrectionRequestStatus.CANCELLED,
        },
      });

      // 3. Audit log for cancellation
      if (context?.userId) {
        await auditService.log(
          {
            institutionId,
            actorUserId: context.userId,
            actorMembershipId: studentMembershipId,
            action: AuditAction.UPDATE,
            entityType: 'attendance_correction_requests',
            entityId: id,
            previousState: { status: CorrectionRequestStatus.PENDING },
            newState: { status: CorrectionRequestStatus.CANCELLED },
            requestId: context.requestId,
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
          },
          tx
        );
      }

      return updatedRequest;
    });
  }
}

export const correctionService = new CorrectionService();
