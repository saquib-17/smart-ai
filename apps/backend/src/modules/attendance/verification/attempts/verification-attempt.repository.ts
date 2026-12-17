import {
  PrismaClient,
  Prisma,
  VerificationAttempt,
  VerificationMethod,
  AttemptResult,
} from '@prisma/client';
import { prisma as defaultPrisma } from '../../../../lib/prisma';

export class VerificationAttemptRepository {
  constructor(private prisma: PrismaClient = defaultPrisma) {}

  async create(
    data: {
      institutionId: string;
      attendanceSessionId: string;
      studentEnrollmentId: string;
      attendanceRecordId?: string | null;
      verificationMethod: VerificationMethod;
      result: AttemptResult;
      failureReason?: string | null;
      requestId?: string | null;
      metadata?: Prisma.InputJsonValue;
    },
    tx?: Prisma.TransactionClient
  ): Promise<VerificationAttempt> {
    const client = tx || this.prisma;
    return client.verificationAttempt.create({
      data: {
        institutionId: data.institutionId,
        attendanceSessionId: data.attendanceSessionId,
        studentEnrollmentId: data.studentEnrollmentId,
        attendanceRecordId: data.attendanceRecordId ?? null,
        verificationMethod: data.verificationMethod,
        result: data.result,
        failureReason: data.failureReason ?? null,
        requestId: data.requestId ?? null,
        metadata: data.metadata ?? undefined,
      },
    });
  }

  /**
   * Links a verification attempt to an attendance record.
   * Permitted once by the database trigger: OLD.attendance_record_id must be NULL.
   */
  async linkAttendanceRecord(
    institutionId: string,
    attemptId: string,
    attendanceRecordId: string,
    tx?: Prisma.TransactionClient
  ): Promise<VerificationAttempt> {
    const client = tx || this.prisma;
    return client.verificationAttempt.update({
      where: {
        id: attemptId,
        institutionId,
      },
      data: {
        attendanceRecordId,
      },
    });
  }

  async findById(
    institutionId: string,
    id: string,
    tx?: Prisma.TransactionClient
  ) {
    const client = tx || this.prisma;
    return client.verificationAttempt.findFirst({
      where: {
        id,
        institutionId,
      },
      include: {
        attendanceSession: {
          select: {
            id: true,
            title: true,
            sessionDate: true,
            status: true,
          },
        },
        studentEnrollment: {
          select: {
            id: true,
            studentMembership: {
              select: {
                id: true,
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
        attendanceRecord: {
          select: {
            id: true,
            status: true,
            verificationStatus: true,
            checkInAt: true,
          },
        },
      },
    });
  }

  async list(
    institutionId: string,
    params: {
      page: number;
      limit: number;
      attendanceSessionId?: string;
      studentEnrollmentId?: string;
      attendanceRecordId?: string;
      verificationMethod?: VerificationMethod;
      result?: AttemptResult;
      startDate?: string;
      endDate?: string;
    },
    tx?: Prisma.TransactionClient
  ) {
    const client = tx || this.prisma;
    const skip = (params.page - 1) * params.limit;

    const where: Prisma.VerificationAttemptWhereInput = {
      institutionId,
      ...(params.attendanceSessionId ? { attendanceSessionId: params.attendanceSessionId } : {}),
      ...(params.studentEnrollmentId ? { studentEnrollmentId: params.studentEnrollmentId } : {}),
      ...(params.attendanceRecordId ? { attendanceRecordId: params.attendanceRecordId } : {}),
      ...(params.verificationMethod ? { verificationMethod: params.verificationMethod } : {}),
      ...(params.result ? { result: params.result } : {}),
      ...(params.startDate || params.endDate
        ? {
            attemptedAt: {
              ...(params.startDate ? { gte: new Date(params.startDate) } : {}),
              ...(params.endDate ? { lte: new Date(params.endDate) } : {}),
            },
          }
        : {}),
    };

    const [total, data] = await Promise.all([
      client.verificationAttempt.count({ where }),
      client.verificationAttempt.findMany({
        where,
        skip,
        take: params.limit,
        orderBy: { attemptedAt: 'desc' },
        include: {
          attendanceSession: {
            select: {
              id: true,
              title: true,
              sessionDate: true,
              status: true,
            },
          },
          studentEnrollment: {
            select: {
              id: true,
              studentMembership: {
                select: {
                  id: true,
                  user: {
                    select: {
                      id: true,
                      firstName: true,
                      lastName: true,
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    return {
      data,
      total,
      page: params.page,
      limit: params.limit,
      totalPages: Math.ceil(total / params.limit) || 1,
    };
  }

  async countRecentFailures(
    institutionId: string,
    studentEnrollmentId: string,
    since: Date,
    tx?: Prisma.TransactionClient
  ): Promise<number> {
    const client = tx || this.prisma;
    return client.verificationAttempt.count({
      where: {
        institutionId,
        studentEnrollmentId,
        result: {
          in: [AttemptResult.FAILED, AttemptResult.REJECTED, AttemptResult.EXPIRED],
        },
        attemptedAt: {
          gte: since,
        },
      },
    });
  }
}

export const verificationAttemptRepository = new VerificationAttemptRepository();
