import { prisma } from '../../../lib/prisma';
import { AttendanceSession, Prisma, SessionStatus } from '@prisma/client';
import {
  CreateAttendanceSessionDto,
  UpdateAttendanceSessionDto,
  AttendanceSessionQueryDto,
} from './attendance-session.validation';
import { PaginatedResult } from '../attendance.types';

const defaultInclude = {
  subjectOffering: {
    select: {
      id: true,
      code: true,
      status: true,
      subject: {
        select: {
          id: true,
          name: true,
          code: true,
          credits: true,
        },
      },
      classSection: {
        select: {
          id: true,
          name: true,
          code: true,
          capacity: true,
          semester: {
            select: {
              id: true,
              name: true,
              semesterNumber: true,
              term: true,
            },
          },
          academicYear: {
            select: {
              id: true,
              name: true,
              isCurrent: true,
            },
          },
          program: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
        },
      },
    },
  },
  teacherAssignment: {
    select: {
      id: true,
      isPrimary: true,
      status: true,
      teacherMembership: {
        select: {
          id: true,
          memberNumber: true,
          status: true,
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
          role: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
        },
      },
    },
  },
  classroom: {
    select: {
      id: true,
      name: true,
      code: true,
      building: true,
      floor: true,
      capacity: true,
      type: true,
      latitude: true,
      longitude: true,
      geofenceRadius: true,
    },
  },
  _count: {
    select: {
      attendanceRecords: true,
      verificationAttempts: true,
    },
  },
};

export class AttendanceSessionRepository {
  async create(
    institutionId: string,
    data: CreateAttendanceSessionDto & {
      geofenceLatitude: number;
      geofenceLongitude: number;
      geofenceRadius: number;
    }
  ): Promise<any> {
    return prisma.attendanceSession.create({
      data: {
        institutionId,
        subjectOfferingId: data.subjectOfferingId,
        teacherAssignmentId: data.teacherAssignmentId,
        classroomId: data.classroomId,
        title: data.title,
        description: data.description,
        sessionDate: data.sessionDate,
        scheduledStart: data.scheduledStart,
        scheduledEnd: data.scheduledEnd,
        status: data.status,
        allowedAttendanceMethods: data.allowedAttendanceMethods,
        geofenceLatitude: data.geofenceLatitude,
        geofenceLongitude: data.geofenceLongitude,
        geofenceRadius: data.geofenceRadius,
        qrEnabled: data.qrEnabled,
        faceVerificationEnabled: data.faceVerificationEnabled,
        gpsVerificationEnabled: data.gpsVerificationEnabled,
        manualAttendanceEnabled: data.manualAttendanceEnabled,
      },
      include: defaultInclude,
    });
  }

  async findById(institutionId: string, id: string): Promise<any | null> {
    return prisma.attendanceSession.findFirst({
      where: {
        id,
        institutionId,
      },
      include: defaultInclude,
    });
  }

  async list(
    institutionId: string,
    query: AttendanceSessionQueryDto
  ): Promise<PaginatedResult<any>> {
    const page = Number(query.page) || 1;
    const limit = Math.min(Number(query.limit) || 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.AttendanceSessionWhereInput = {
      institutionId,
      ...(query.subjectOfferingId && { subjectOfferingId: query.subjectOfferingId }),
      ...(query.teacherAssignmentId && { teacherAssignmentId: query.teacherAssignmentId }),
      ...(query.classroomId && { classroomId: query.classroomId }),
      ...(query.status && { status: query.status }),
      ...(query.teacherMembershipId && {
        teacherAssignment: {
          teacherMembershipId: query.teacherMembershipId,
        },
      }),
      ...(query.classSectionId && {
        subjectOffering: {
          classSectionId: query.classSectionId,
        },
      }),
      ...(query.startDate &&
        query.endDate && {
          sessionDate: {
            gte: new Date(query.startDate),
            lte: new Date(query.endDate),
          },
        }),
      ...(query.search && {
        OR: [
          { title: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
          {
            subjectOffering: {
              subject: {
                OR: [
                  { name: { contains: query.search, mode: 'insensitive' } },
                  { code: { contains: query.search, mode: 'insensitive' } },
                ],
              },
            },
          },
        ],
      }),
    };

    const [total, data] = await Promise.all([
      prisma.attendanceSession.count({ where }),
      prisma.attendanceSession.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ sessionDate: 'desc' }, { scheduledStart: 'desc' }],
        include: defaultInclude,
      }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findBySubjectOffering(
    institutionId: string,
    subjectOfferingId: string
  ): Promise<any[]> {
    return prisma.attendanceSession.findMany({
      where: {
        institutionId,
        subjectOfferingId,
      },
      orderBy: [{ sessionDate: 'desc' }, { scheduledStart: 'desc' }],
      include: defaultInclude,
    });
  }

  async findByTeacher(
    institutionId: string,
    teacherMembershipId: string
  ): Promise<any[]> {
    return prisma.attendanceSession.findMany({
      where: {
        institutionId,
        teacherAssignment: {
          teacherMembershipId,
        },
      },
      orderBy: [{ sessionDate: 'desc' }, { scheduledStart: 'desc' }],
      include: defaultInclude,
    });
  }

  async update(
    _institutionId: string,
    id: string,
    data: UpdateAttendanceSessionDto
  ): Promise<any> {
    return prisma.attendanceSession.update({
      where: { id },
      data,
      include: defaultInclude,
    });
  }

  async updateStatus(
    _institutionId: string,
    id: string,
    status: SessionStatus,
    actualStart?: Date | null,
    actualEnd?: Date | null
  ): Promise<any> {
    return prisma.attendanceSession.update({
      where: { id },
      data: {
        status,
        ...(actualStart !== undefined && { actualStart }),
        ...(actualEnd !== undefined && { actualEnd }),
      },
      include: defaultInclude,
    });
  }

  async countDependents(
    institutionId: string,
    id: string
  ): Promise<{ attendanceRecords: number; verificationAttempts: number }> {
    const [attendanceRecords, verificationAttempts] = await Promise.all([
      prisma.attendanceRecord.count({ where: { attendanceSessionId: id, institutionId } }),
      prisma.verificationAttempt.count({ where: { attendanceSessionId: id, institutionId } }),
    ]);
    return { attendanceRecords, verificationAttempts };
  }

  async delete(_institutionId: string, id: string): Promise<AttendanceSession> {
    return prisma.attendanceSession.delete({
      where: { id },
    });
  }
}

export const attendanceSessionRepository = new AttendanceSessionRepository();
