import { prisma } from '../../../lib/prisma';
import { CreateSemesterDto, UpdateSemesterDto, SemesterQueryDto } from './semester.validation';
import { PaginatedResult } from '../academic.types';
import { Semester } from '@prisma/client';

export class SemesterRepository {
  async create(institutionId: string, data: CreateSemesterDto): Promise<Semester> {
    return prisma.semester.create({
      data: {
        institutionId,
        programId: data.programId,
        academicYearId: data.academicYearId,
        name: data.name,
        semesterNumber: data.semesterNumber,
        term: data.term,
        startDate: data.startDate,
        endDate: data.endDate,
        isActive: data.isActive ?? true,
      },
      include: {
        program: { select: { id: true, name: true, code: true } },
        academicYear: { select: { id: true, name: true, isCurrent: true } },
      },
    });
  }

  async findById(institutionId: string, id: string) {
    return prisma.semester.findFirst({
      where: {
        id,
        institutionId,
      },
      include: {
        program: { select: { id: true, name: true, code: true } },
        academicYear: { select: { id: true, name: true, isCurrent: true } },
        _count: {
          select: {
            classSections: true,
            studentEnrollments: true,
          },
        },
      },
    });
  }

  async findByProgramYearNumber(
    programId: string,
    academicYearId: string,
    semesterNumber: number
  ): Promise<Semester | null> {
    return prisma.semester.findFirst({
      where: {
        programId,
        academicYearId,
        semesterNumber,
      },
    });
  }

  async findAll(institutionId: string, query: SemesterQueryDto): Promise<PaginatedResult<Semester>> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = {
      institutionId,
    };

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.programId) {
      where.programId = query.programId;
    }

    if (query.academicYearId) {
      where.academicYearId = query.academicYearId;
    }

    if (query.term) {
      where.term = query.term;
    }

    if (query.search) {
      where.name = { contains: query.search, mode: 'insensitive' };
    }

    const [total, data] = await Promise.all([
      prisma.semester.count({ where }),
      prisma.semester.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ academicYear: { startDate: 'desc' } }, { semesterNumber: 'asc' }],
        include: {
          program: { select: { id: true, name: true, code: true } },
          academicYear: { select: { id: true, name: true, isCurrent: true } },
          _count: {
            select: {
              classSections: true,
              studentEnrollments: true,
            },
          },
        },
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

  async update(_institutionId: string, id: string, data: UpdateSemesterDto): Promise<Semester> {
    return prisma.semester.update({
      where: { id },
      data,
      include: {
        program: { select: { id: true, name: true, code: true } },
        academicYear: { select: { id: true, name: true, isCurrent: true } },
      },
    });
  }

  async countDependents(institutionId: string, id: string): Promise<{ classSections: number; studentEnrollments: number }> {
    const [classSections, studentEnrollments] = await Promise.all([
      prisma.classSection.count({ where: { semesterId: id, institutionId } }),
      prisma.studentEnrollment.count({ where: { semesterId: id, institutionId } }),
    ]);
    return { classSections, studentEnrollments };
  }

  async delete(_institutionId: string, id: string): Promise<Semester> {
    return prisma.semester.delete({
      where: { id },
    });
  }
}

export const semesterRepository = new SemesterRepository();
