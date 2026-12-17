import { prisma } from '../../../lib/prisma';
import { TeacherAssignment, Prisma, AssignmentStatus } from '@prisma/client';
import {
  CreateTeacherAssignmentDto,
  UpdateTeacherAssignmentDto,
  TeacherAssignmentQueryDto,
} from './teacher-assignment.validation';
import { PaginatedResult } from '../academic-relationships.types';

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
          program: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
          academicYear: {
            select: {
              id: true,
              name: true,
              isCurrent: true,
            },
          },
          semester: {
            select: {
              id: true,
              name: true,
              semesterNumber: true,
              term: true,
            },
          },
        },
      },
    },
  },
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
  _count: {
    select: {
      attendanceSessions: true,
    },
  },
};

export class TeacherAssignmentRepository {
  async create(institutionId: string, data: CreateTeacherAssignmentDto): Promise<TeacherAssignment> {
    const isPrimary = data.isPrimary ?? true;

    return prisma.$transaction(async (tx) => {
      if (isPrimary) {
        // Acquire pessimistic row lock on the parent subject offering to serialize concurrent primary teacher assignments
        await tx.$queryRaw`SELECT id FROM subject_offerings WHERE id = ${data.subjectOfferingId}::uuid AND institution_id = ${institutionId}::uuid FOR UPDATE`;

        await tx.teacherAssignment.updateMany({
          where: {
            institutionId,
            subjectOfferingId: data.subjectOfferingId,
            isPrimary: true,
          },
          data: {
            isPrimary: false,
          },
        });
      }

      return tx.teacherAssignment.create({
        data: {
          institutionId,
          subjectOfferingId: data.subjectOfferingId,
          teacherMembershipId: data.teacherMembershipId,
          isPrimary,
          status: data.status,
          assignedAt: data.assignedAt ?? new Date(),
          endDate: data.endDate,
        },
        include: defaultInclude,
      });
    });
  }

  async findById(institutionId: string, id: string): Promise<TeacherAssignment | null> {
    return prisma.teacherAssignment.findFirst({
      where: {
        id,
        institutionId,
      },
      include: defaultInclude,
    });
  }

  async findByOfferingAndTeacher(
    institutionId: string,
    subjectOfferingId: string,
    teacherMembershipId: string
  ): Promise<TeacherAssignment | null> {
    return prisma.teacherAssignment.findFirst({
      where: {
        institutionId,
        subjectOfferingId,
        teacherMembershipId,
      },
    });
  }

  async list(
    institutionId: string,
    query: TeacherAssignmentQueryDto
  ): Promise<PaginatedResult<TeacherAssignment>> {
    const page = Number(query.page) || 1;
    const limit = Math.min(Number(query.limit) || 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.TeacherAssignmentWhereInput = {
      institutionId,
      ...(query.teacherMembershipId && { teacherMembershipId: query.teacherMembershipId }),
      ...(query.subjectOfferingId && { subjectOfferingId: query.subjectOfferingId }),
      ...(query.isPrimary !== undefined && { isPrimary: query.isPrimary }),
      ...(query.status && { status: query.status }),
      ...(query.search && {
        OR: [
          {
            teacherMembership: {
              user: {
                OR: [
                  { firstName: { contains: query.search, mode: 'insensitive' } },
                  { lastName: { contains: query.search, mode: 'insensitive' } },
                  { email: { contains: query.search, mode: 'insensitive' } },
                ],
              },
            },
          },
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
      prisma.teacherAssignment.count({ where }),
      prisma.teacherAssignment.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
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

  async findByTeacher(institutionId: string, teacherMembershipId: string): Promise<TeacherAssignment[]> {
    return prisma.teacherAssignment.findMany({
      where: {
        institutionId,
        teacherMembershipId,
      },
      orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
      include: defaultInclude,
    });
  }

  async findByOffering(institutionId: string, subjectOfferingId: string): Promise<TeacherAssignment[]> {
    return prisma.teacherAssignment.findMany({
      where: {
        institutionId,
        subjectOfferingId,
      },
      orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
      include: defaultInclude,
    });
  }

  async update(
    institutionId: string,
    id: string,
    subjectOfferingId: string,
    data: UpdateTeacherAssignmentDto
  ): Promise<TeacherAssignment> {
    return prisma.$transaction(async (tx) => {
      if (data.isPrimary === true) {
        // Acquire pessimistic row lock on the parent subject offering to serialize concurrent primary teacher promotions
        await tx.$queryRaw`SELECT id FROM subject_offerings WHERE id = ${subjectOfferingId}::uuid AND institution_id = ${institutionId}::uuid FOR UPDATE`;

        await tx.teacherAssignment.updateMany({
          where: {
            institutionId,
            subjectOfferingId,
            isPrimary: true,
            id: { not: id },
          },
          data: {
            isPrimary: false,
          },
        });
      }

      return tx.teacherAssignment.update({
        where: { id },
        data,
        include: defaultInclude,
      });
    });
  }

  async updateStatus(
    _institutionId: string,
    id: string,
    status: AssignmentStatus,
    endDate?: Date | null
  ): Promise<TeacherAssignment> {
    return prisma.teacherAssignment.update({
      where: { id },
      data: {
        status,
        ...(endDate !== undefined && { endDate }),
      },
      include: defaultInclude,
    });
  }

  async countDependents(institutionId: string, id: string): Promise<{ attendanceSessions: number }> {
    const attendanceSessions = await prisma.attendanceSession.count({
      where: { teacherAssignmentId: id, institutionId },
    });
    return { attendanceSessions };
  }

  async delete(_institutionId: string, id: string): Promise<TeacherAssignment> {
    return prisma.teacherAssignment.delete({
      where: { id },
    });
  }
}

export const teacherAssignmentRepository = new TeacherAssignmentRepository();
