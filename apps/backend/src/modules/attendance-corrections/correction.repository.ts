import { Prisma, AttendanceCorrectionRequest, CorrectionRequestStatus, AttendanceStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';

export interface CreateCorrectionDbInput {
  institutionId: string;
  attendanceRecordId: string;
  studentEnrollmentId: string;
  studentMembershipId: string;
  requestedStatus: AttendanceStatus;
  reason: string;
}

export interface CorrectionFilterOptions {
  status?: CorrectionRequestStatus;
  studentEnrollmentId?: string;
  studentMembershipId?: string;
  attendanceRecordId?: string;
  subjectOfferingId?: string;
  page?: number;
  limit?: number;
}

export class CorrectionRepository {
  /**
   * Create a new attendance correction request.
   */
  async create(
    data: CreateCorrectionDbInput,
    tx?: Prisma.TransactionClient
  ): Promise<AttendanceCorrectionRequest> {
    const client = tx ?? prisma;
    return client.attendanceCorrectionRequest.create({
      data: {
        institutionId: data.institutionId,
        attendanceRecordId: data.attendanceRecordId,
        studentEnrollmentId: data.studentEnrollmentId,
        studentMembershipId: data.studentMembershipId,
        requestedStatus: data.requestedStatus,
        reason: data.reason,
        status: CorrectionRequestStatus.PENDING,
      },
    });
  }

  /**
   * Find by ID with relations.
   */
  async findById(
    institutionId: string,
    id: string,
    tx?: Prisma.TransactionClient
  ): Promise<any | null> {
    const client = tx ?? prisma;
    return client.attendanceCorrectionRequest.findFirst({
      where: { id, institutionId },
      include: {
        attendanceRecord: {
          include: {
            attendanceSession: {
              include: {
                subjectOffering: {
                  include: {
                    subject: true,
                  },
                },
              },
            },
          },
        },
        studentEnrollment: {
          include: {
            classSection: true,
            program: true,
          },
        },
        studentMembership: {
          include: {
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
        reviewedByMembership: {
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
              },
            },
            role: true,
          },
        },
      },
    });
  }

  /**
   * Find pending request for an attendance record.
   */
  async findPendingByRecordId(
    institutionId: string,
    attendanceRecordId: string,
    tx?: Prisma.TransactionClient
  ): Promise<AttendanceCorrectionRequest | null> {
    const client = tx ?? prisma;
    return client.attendanceCorrectionRequest.findFirst({
      where: {
        institutionId,
        attendanceRecordId,
        status: CorrectionRequestStatus.PENDING,
      },
    });
  }

  /**
   * List paginated correction requests with filtering.
   */
  async findMany(
    institutionId: string,
    filters: CorrectionFilterOptions = {},
    tx?: Prisma.TransactionClient
  ): Promise<{ requests: any[]; total: number; page: number; limit: number; totalPages: number }> {
    const client = tx ?? prisma;
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.AttendanceCorrectionRequestWhereInput = {
      institutionId,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.studentEnrollmentId ? { studentEnrollmentId: filters.studentEnrollmentId } : {}),
      ...(filters.studentMembershipId ? { studentMembershipId: filters.studentMembershipId } : {}),
      ...(filters.attendanceRecordId ? { attendanceRecordId: filters.attendanceRecordId } : {}),
      ...(filters.subjectOfferingId
        ? {
            attendanceRecord: {
              attendanceSession: {
                subjectOfferingId: filters.subjectOfferingId,
              },
            },
          }
        : {}),
    };

    const [requests, total] = await Promise.all([
      client.attendanceCorrectionRequest.findMany({
        where,
        orderBy: { requestedAt: 'desc' },
        skip,
        take: limit,
        include: {
          attendanceRecord: {
            include: {
              attendanceSession: {
                select: {
                  id: true,
                  title: true,
                  sessionDate: true,
                  subjectOffering: {
                    select: {
                      id: true,
                      code: true,
                      subject: {
                        select: {
                          name: true,
                          code: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          studentMembership: {
            include: {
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
          reviewedByMembership: {
            include: {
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
      }),
      client.attendanceCorrectionRequest.count({ where }),
    ]);

    return {
      requests,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Update request status and review details.
   */
  async updateStatus(
    _institutionId: string,
    id: string,
    data: {
      status: CorrectionRequestStatus;
      reviewedByMembershipId?: string | null;
      reviewerRemarks?: string | null;
      reviewedAt?: Date | null;
    },
    tx?: Prisma.TransactionClient
  ): Promise<AttendanceCorrectionRequest> {
    const client = tx ?? prisma;
    return client.attendanceCorrectionRequest.update({
      where: { id },
      data: {
        status: data.status,
        reviewedByMembershipId: data.reviewedByMembershipId,
        reviewerRemarks: data.reviewerRemarks,
        reviewedAt: data.reviewedAt,
      },
    });
  }
}

export const correctionRepository = new CorrectionRepository();
