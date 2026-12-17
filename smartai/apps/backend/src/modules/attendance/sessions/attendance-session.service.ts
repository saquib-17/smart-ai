import { attendanceSessionRepository, AttendanceSessionRepository } from './attendance-session.repository';
import {
  CreateAttendanceSessionDto,
  UpdateAttendanceSessionDto,
  AttendanceSessionQueryDto,
} from './attendance-session.validation';
import { subjectOfferingRepository } from '../../academic-relationships/subject-offerings/subject-offering.repository';
import { teacherAssignmentRepository } from '../../academic-relationships/teacher-assignments/teacher-assignment.repository';
import { classroomRepository } from '../../academic/classrooms/classroom.repository';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../middleware/error-handler';
import { SessionStatus, AuditAction } from '@prisma/client';

export interface AuditContext {
  actorUserId: string;
  actorMembershipId?: string;
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
}

export class AttendanceSessionService {
  constructor(private repo: AttendanceSessionRepository = attendanceSessionRepository) {}

  async createSession(
    institutionId: string,
    data: CreateAttendanceSessionDto,
    context?: AuditContext
  ) {
    // 1. Verify subject offering exists in this institution
    const offering = await subjectOfferingRepository.findById(institutionId, data.subjectOfferingId);
    if (!offering) {
      throw AppError.notFound('Subject offering not found in this institution', 'OFFERING_NOT_FOUND');
    }

    // 2. Verify teacher assignment exists in this institution
    const assignment = await teacherAssignmentRepository.findById(
      institutionId,
      data.teacherAssignmentId
    );
    if (!assignment) {
      throw AppError.notFound(
        'Teacher assignment not found in this institution',
        'ASSIGNMENT_NOT_FOUND'
      );
    }

    // 3. Verify teacher assignment is assigned to this offering
    if (assignment.subjectOfferingId !== data.subjectOfferingId) {
      throw AppError.badRequest(
        'Teacher assignment does not match the subject offering',
        'TEACHER_NOT_ASSIGNED_TO_OFFERING'
      );
    }

    if (assignment.status !== 'ACTIVE') {
      throw AppError.badRequest(
        'Teacher assignment is not active',
        'INACTIVE_TEACHER_ASSIGNMENT'
      );
    }

    // 4. Resolve classroom and geofence coordinates
    let geofenceLatitude = data.geofenceLatitude;
    let geofenceLongitude = data.geofenceLongitude;
    let geofenceRadius = data.geofenceRadius;

    if (data.classroomId) {
      const classroom = await classroomRepository.findById(institutionId, data.classroomId);
      if (!classroom) {
        throw AppError.notFound('Classroom not found in this institution', 'CLASSROOM_NOT_FOUND');
      }
      if (geofenceLatitude === undefined) geofenceLatitude = classroom.latitude;
      if (geofenceLongitude === undefined) geofenceLongitude = classroom.longitude;
      if (geofenceRadius === undefined && classroom.geofenceRadius) {
        geofenceRadius = classroom.geofenceRadius;
      }
    }

    if (geofenceRadius === undefined) {
      geofenceRadius = 35.0;
    }

    if (geofenceLatitude === undefined || geofenceLongitude === undefined) {
      throw AppError.badRequest(
        'Geofence latitude and longitude are required when classroom is not specified',
        'MISSING_GEOFENCE_COORDINATES'
      );
    }

    // 5. Create session in database
    const session = await this.repo.create(institutionId, {
      ...data,
      geofenceLatitude,
      geofenceLongitude,
      geofenceRadius,
    });

    // 6. Record audit log if context provided
    if (context?.actorUserId) {
      await prisma.auditLog.create({
        data: {
          institutionId,
          actorUserId: context.actorUserId,
          actorMembershipId: context.actorMembershipId,
          action: AuditAction.CREATE,
          entityType: 'attendance_sessions',
          entityId: session.id,
          newState: {
            id: session.id,
            title: session.title,
            status: session.status,
            sessionDate: session.sessionDate,
            scheduledStart: session.scheduledStart,
            scheduledEnd: session.scheduledEnd,
          },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
      });
    }

    return session;
  }

  async getSessionById(institutionId: string, id: string) {
    const session = await this.repo.findById(institutionId, id);
    if (!session) {
      throw AppError.notFound('Attendance session not found', 'SESSION_NOT_FOUND');
    }
    return session;
  }

  async listSessions(institutionId: string, query: AttendanceSessionQueryDto) {
    return this.repo.list(institutionId, query);
  }

  async getSessionsBySubjectOffering(institutionId: string, subjectOfferingId: string) {
    const offering = await subjectOfferingRepository.findById(institutionId, subjectOfferingId);
    if (!offering) {
      throw AppError.notFound('Subject offering not found in this institution', 'OFFERING_NOT_FOUND');
    }
    return this.repo.findBySubjectOffering(institutionId, subjectOfferingId);
  }

  async getSessionsByTeacher(institutionId: string, teacherMembershipId: string) {
    const membership = await prisma.institutionMembership.findFirst({
      where: {
        id: teacherMembershipId,
        institutionId,
      },
    });
    if (!membership) {
      throw AppError.notFound('Teacher membership not found in this institution', 'MEMBERSHIP_NOT_FOUND');
    }
    return this.repo.findByTeacher(institutionId, teacherMembershipId);
  }

  async updateSession(
    institutionId: string,
    id: string,
    data: UpdateAttendanceSessionDto,
    context?: AuditContext
  ) {
    const existing = await this.getSessionById(institutionId, id);

    if (existing.status === SessionStatus.COMPLETED || existing.status === SessionStatus.CANCELLED) {
      throw AppError.badRequest(
        `Cannot update a session with status ${existing.status}`,
        'SESSION_TERMINATED'
      );
    }

    if (data.classroomId) {
      const classroom = await classroomRepository.findById(institutionId, data.classroomId);
      if (!classroom) {
        throw AppError.notFound('Classroom not found in this institution', 'CLASSROOM_NOT_FOUND');
      }
    }

    const updated = await this.repo.update(institutionId, id, data);

    if (context?.actorUserId) {
      await prisma.auditLog.create({
        data: {
          institutionId,
          actorUserId: context.actorUserId,
          actorMembershipId: context.actorMembershipId,
          action: AuditAction.UPDATE,
          entityType: 'attendance_sessions',
          entityId: id,
          previousState: {
            title: existing.title,
            description: existing.description,
            status: existing.status,
          },
          newState: {
            title: updated.title,
            description: updated.description,
            status: updated.status,
          },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
      });
    }

    return updated;
  }

  async startSession(institutionId: string, id: string, context?: AuditContext) {
    const existing = await this.getSessionById(institutionId, id);

    if (existing.status === SessionStatus.ACTIVE) {
      throw AppError.badRequest('Session is already active', 'SESSION_ALREADY_ACTIVE');
    }

    if (existing.status === SessionStatus.COMPLETED || existing.status === SessionStatus.CANCELLED) {
      throw AppError.badRequest(
        `Cannot start a session with status ${existing.status}`,
        'INVALID_SESSION_TRANSITION'
      );
    }

    const actualStart = existing.actualStart ?? new Date();
    const updated = await this.repo.updateStatus(institutionId, id, SessionStatus.ACTIVE, actualStart);

    if (context?.actorUserId) {
      await prisma.auditLog.create({
        data: {
          institutionId,
          actorUserId: context.actorUserId,
          actorMembershipId: context.actorMembershipId,
          action: AuditAction.UPDATE,
          entityType: 'attendance_sessions',
          entityId: id,
          previousState: { status: existing.status },
          newState: { status: SessionStatus.ACTIVE, actualStart },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
      });
    }

    return updated;
  }

  async closeSession(institutionId: string, id: string, context?: AuditContext) {
    const existing = await this.getSessionById(institutionId, id);

    if (existing.status !== SessionStatus.ACTIVE) {
      throw AppError.badRequest(
        `Only an active session can be closed (current status: ${existing.status})`,
        'SESSION_NOT_ACTIVE'
      );
    }

    const actualEnd = new Date();
    const updated = await this.repo.updateStatus(
      institutionId,
      id,
      SessionStatus.COMPLETED,
      existing.actualStart,
      actualEnd
    );

    if (context?.actorUserId) {
      await prisma.auditLog.create({
        data: {
          institutionId,
          actorUserId: context.actorUserId,
          actorMembershipId: context.actorMembershipId,
          action: AuditAction.UPDATE,
          entityType: 'attendance_sessions',
          entityId: id,
          previousState: { status: existing.status },
          newState: { status: SessionStatus.COMPLETED, actualEnd },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
      });
    }

    return updated;
  }

  async cancelSession(institutionId: string, id: string, context?: AuditContext) {
    const existing = await this.getSessionById(institutionId, id);

    if (existing.status === SessionStatus.COMPLETED) {
      throw AppError.badRequest(
        'Cannot cancel a session that is already completed',
        'SESSION_ALREADY_COMPLETED'
      );
    }

    if (existing.status === SessionStatus.CANCELLED) {
      throw AppError.badRequest('Session is already cancelled', 'SESSION_ALREADY_CANCELLED');
    }

    const actualEnd = existing.status === SessionStatus.ACTIVE ? new Date() : existing.actualEnd;
    const updated = await this.repo.updateStatus(
      institutionId,
      id,
      SessionStatus.CANCELLED,
      existing.actualStart,
      actualEnd
    );

    if (context?.actorUserId) {
      await prisma.auditLog.create({
        data: {
          institutionId,
          actorUserId: context.actorUserId,
          actorMembershipId: context.actorMembershipId,
          action: AuditAction.UPDATE,
          entityType: 'attendance_sessions',
          entityId: id,
          previousState: { status: existing.status },
          newState: { status: SessionStatus.CANCELLED, actualEnd },
          requestId: context.requestId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
        },
      });
    }

    return updated;
  }

  async deleteSession(institutionId: string, id: string) {
    await this.getSessionById(institutionId, id);

    const dependents = await this.repo.countDependents(institutionId, id);
    if (dependents.attendanceRecords > 0 || dependents.verificationAttempts > 0) {
      throw AppError.conflict(
        `Cannot delete session because it has associated records (${dependents.attendanceRecords} attendance record(s), ${dependents.verificationAttempts} verification attempt(s)). Cancel the session instead.`,
        'SESSION_HAS_DEPENDENTS'
      );
    }

    return this.repo.delete(institutionId, id);
  }
}

export const attendanceSessionService = new AttendanceSessionService();
