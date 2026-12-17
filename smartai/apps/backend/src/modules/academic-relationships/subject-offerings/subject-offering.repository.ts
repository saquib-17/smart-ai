import { prisma } from '../../../lib/prisma';
import { SubjectOffering, Prisma, OfferingStatus } from '@prisma/client';
import {
  CreateSubjectOfferingDto,
  UpdateSubjectOfferingDto,
  SubjectOfferingQueryDto,
} from './subject-offering.validation';
import { PaginatedResult } from '../academic-relationships.types';

const defaultInclude = {
  subject: {
    select: {
      id: true,
      name: true,
      code: true,
      credits: true,
      departmentId: true,
      department: {
        select: {
          id: true,
          name: true,
          code: true,
        },
      },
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
  teacherAssignments: {
    where: {
      status: 'ACTIVE' as const,
    },
    select: {
      id: true,
      isPrimary: true,
      status: true,
      teacherMembership: {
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
  _count: {
    select: {
      teacherAssignments: true,
      attendanceSessions: true,
    },
  },
};

export class SubjectOfferingRepository {
  async create(institutionId: string, data: CreateSubjectOfferingDto): Promise<SubjectOffering> {
    return prisma.subjectOffering.create({
      data: {
        institutionId,
        subjectId: data.subjectId,
        classSectionId: data.classSectionId,
        code: data.code,
        status: data.status,
      },
      include: defaultInclude,
    });
  }

  async findById(institutionId: string, id: string): Promise<SubjectOffering | null> {
    return prisma.subjectOffering.findFirst({
      where: {
        id,
        institutionId,
      },
      include: defaultInclude,
    });
  }

  async findBySubjectAndSection(
    institutionId: string,
    subjectId: string,
    classSectionId: string
  ): Promise<SubjectOffering | null> {
    return prisma.subjectOffering.findFirst({
      where: {
        institutionId,
        subjectId,
        classSectionId,
      },
    });
  }

  async list(
    institutionId: string,
    query: SubjectOfferingQueryDto
  ): Promise<PaginatedResult<SubjectOffering>> {
    const page = Number(query.page) || 1;
    const limit = Math.min(Number(query.limit) || 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.SubjectOfferingWhereInput = {
      institutionId,
      ...(query.subjectId && { subjectId: query.subjectId }),
      ...(query.classSectionId && { classSectionId: query.classSectionId }),
      ...(query.status && { status: query.status }),
      ...(query.search && {
        OR: [
          { code: { contains: query.search, mode: 'insensitive' } },
          { subject: { name: { contains: query.search, mode: 'insensitive' } } },
          { subject: { code: { contains: query.search, mode: 'insensitive' } } },
          { classSection: { name: { contains: query.search, mode: 'insensitive' } } },
        ],
      }),
    };

    const [total, data] = await Promise.all([
      prisma.subjectOffering.count({ where }),
      prisma.subjectOffering.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ createdAt: 'desc' }],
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

  async findBySection(institutionId: string, classSectionId: string): Promise<SubjectOffering[]> {
    return prisma.subjectOffering.findMany({
      where: {
        institutionId,
        classSectionId,
      },
      orderBy: [{ createdAt: 'desc' }],
      include: defaultInclude,
    });
  }

  async findBySubject(institutionId: string, subjectId: string): Promise<SubjectOffering[]> {
    return prisma.subjectOffering.findMany({
      where: {
        institutionId,
        subjectId,
      },
      orderBy: [{ createdAt: 'desc' }],
      include: defaultInclude,
    });
  }

  async update(
    _institutionId: string,
    id: string,
    data: UpdateSubjectOfferingDto
  ): Promise<SubjectOffering> {
    return prisma.subjectOffering.update({
      where: { id },
      data,
      include: defaultInclude,
    });
  }

  async updateStatus(
    _institutionId: string,
    id: string,
    status: OfferingStatus
  ): Promise<SubjectOffering> {
    return prisma.subjectOffering.update({
      where: { id },
      data: { status },
      include: defaultInclude,
    });
  }

  async countDependents(
    institutionId: string,
    id: string
  ): Promise<{ teacherAssignments: number; attendanceSessions: number }> {
    const [teacherAssignments, attendanceSessions] = await Promise.all([
      prisma.teacherAssignment.count({ where: { subjectOfferingId: id, institutionId } }),
      prisma.attendanceSession.count({ where: { subjectOfferingId: id, institutionId } }),
    ]);
    return { teacherAssignments, attendanceSessions };
  }

  async delete(_institutionId: string, id: string): Promise<SubjectOffering> {
    return prisma.subjectOffering.delete({
      where: { id },
    });
  }
}

export const subjectOfferingRepository = new SubjectOfferingRepository();
