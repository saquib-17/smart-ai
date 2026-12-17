import { prisma } from '../../../lib/prisma';
import { Prisma, AttendanceStatus, AttendanceMethod, AttendanceVerificationStatus } from '@prisma/client';
import { AttendanceRecordQueryDto } from './attendance-record.validation';
import { PaginatedResult } from '../attendance.types';

export class AttendanceRecordRepository {
  private defaultInclude = {
    attendanceSession: {
      select: {
        id: true,
        title: true,
        sessionDate: true,
        scheduledStart: true,
        scheduledEnd: true,
        actualStart: true,
        actualEnd: true,
        status: true,
        subjectOffering: {
          select: {
            id: true,
            subject: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },
            classSection: {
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
    studentEnrollment: {
      select: {
        id: true,
        rollNumber: true,
        status: true,
        studentMembership: {
          select: {
            id: true,
            memberNumber: true,
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
              },
            },
          },
        },
      },
    },
    markedByMembership: {
      select: {
        id: true,
        memberNumber: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    },
  };

  async create(data: {
    institutionId: string;
    attendanceSessionId: string;
    studentEnrollmentId: string;
    status: AttendanceStatus;
    attendanceMethod: AttendanceMethod;
    verificationStatus: AttendanceVerificationStatus;
    checkInAt?: Date;
    isManuallyMarked?: boolean;
    markedByMembershipId?: string | null;
    correctionReason?: string | null;
  }) {
    return prisma.attendanceRecord.create({
      data: {
        institutionId: data.institutionId,
        attendanceSessionId: data.attendanceSessionId,
        studentEnrollmentId: data.studentEnrollmentId,
        status: data.status,
        attendanceMethod: data.attendanceMethod,
        verificationStatus: data.verificationStatus,
        checkInAt: data.checkInAt ?? new Date(),
        isManuallyMarked: data.isManuallyMarked ?? false,
        markedByMembershipId: data.markedByMembershipId ?? null,
        correctionReason: data.correctionReason ?? null,
      },
      include: this.defaultInclude,
    });
  }

  async findById(institutionId: string, id: string) {
    return prisma.attendanceRecord.findFirst({
      where: {
        id,
        institutionId,
      },
      include: this.defaultInclude,
    });
  }

  async findBySessionAndEnrollment(
    institutionId: string,
    attendanceSessionId: string,
    studentEnrollmentId: string
  ) {
    return prisma.attendanceRecord.findFirst({
      where: {
        institutionId,
        attendanceSessionId,
        studentEnrollmentId,
      },
      include: this.defaultInclude,
    });
  }

  async list(
    institutionId: string,
    query: AttendanceRecordQueryDto
  ): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.AttendanceRecordWhereInput = {
      institutionId,
    };

    if (query.attendanceSessionId) {
      where.attendanceSessionId = query.attendanceSessionId;
    }

    if (query.studentEnrollmentId) {
      where.studentEnrollmentId = query.studentEnrollmentId;
    }

    if (query.classSectionId) {
      where.studentEnrollment = {
        is: {
          ...(query.studentMembershipId && { studentMembershipId: query.studentMembershipId }),
          classSectionId: query.classSectionId,
        },
      };
    } else if (query.studentMembershipId) {
      where.studentEnrollment = {
        is: {
          studentMembershipId: query.studentMembershipId,
        },
      };
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.attendanceMethod) {
      where.attendanceMethod = query.attendanceMethod;
    }

    if (query.verificationStatus) {
      where.verificationStatus = query.verificationStatus;
    }

    if (query.subjectOfferingId) {
      where.attendanceSession = {
        is: {
          subjectOfferingId: query.subjectOfferingId,
        },
      };
    }

    if (query.startDate || query.endDate) {
      where.checkInAt = {};
      if (query.startDate) {
        where.checkInAt.gte = new Date(query.startDate);
      }
      if (query.endDate) {
        where.checkInAt.lte = new Date(query.endDate);
      }
    }

    const [total, data] = await Promise.all([
      prisma.attendanceRecord.count({ where }),
      prisma.attendanceRecord.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ checkInAt: 'desc' }, { createdAt: 'desc' }],
        include: this.defaultInclude,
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

  async findBySession(institutionId: string, attendanceSessionId: string) {
    return prisma.attendanceRecord.findMany({
      where: {
        institutionId,
        attendanceSessionId,
      },
      orderBy: { createdAt: 'asc' },
      include: this.defaultInclude,
    });
  }

  async findByStudent(institutionId: string, studentMembershipId: string) {
    return prisma.attendanceRecord.findMany({
      where: {
        institutionId,
        studentEnrollment: {
          studentMembershipId,
        },
      },
      orderBy: [{ checkInAt: 'desc' }, { createdAt: 'desc' }],
      include: this.defaultInclude,
    });
  }

  async findByOffering(institutionId: string, subjectOfferingId: string) {
    return prisma.attendanceRecord.findMany({
      where: {
        institutionId,
        attendanceSession: {
          subjectOfferingId,
        },
      },
      orderBy: [{ checkInAt: 'desc' }, { createdAt: 'desc' }],
      include: this.defaultInclude,
    });
  }

  async findBySection(institutionId: string, classSectionId: string) {
    return prisma.attendanceRecord.findMany({
      where: {
        institutionId,
        studentEnrollment: {
          classSectionId,
        },
      },
      orderBy: [{ checkInAt: 'desc' }, { createdAt: 'desc' }],
      include: this.defaultInclude,
    });
  }

  async update(
    _institutionId: string,
    id: string,
    data: {
      status?: AttendanceStatus;
      verificationStatus?: AttendanceVerificationStatus;
      isManuallyMarked?: boolean;
      markedByMembershipId?: string | null;
      correctionReason?: string | null;
      checkOutAt?: Date | null;
    }
  ) {
    return prisma.attendanceRecord.update({
      where: { id },
      data: {
        ...(data.status !== undefined && { status: data.status }),
        ...(data.verificationStatus !== undefined && {
          verificationStatus: data.verificationStatus,
        }),
        ...(data.isManuallyMarked !== undefined && {
          isManuallyMarked: data.isManuallyMarked,
        }),
        ...(data.markedByMembershipId !== undefined && {
          markedByMembershipId: data.markedByMembershipId,
        }),
        ...(data.correctionReason !== undefined && {
          correctionReason: data.correctionReason,
        }),
        ...(data.checkOutAt !== undefined && { checkOutAt: data.checkOutAt }),
      },
      include: this.defaultInclude,
    });
  }
}

export const attendanceRecordRepository = new AttendanceRecordRepository();
