import { prisma } from '../../../lib/prisma';
import { CreateAcademicYearDto, UpdateAcademicYearDto, AcademicYearQueryDto } from './academic-year.validation';
import { PaginatedResult } from '../academic.types';
import { AcademicYear } from '@prisma/client';

export class AcademicYearRepository {
  async create(institutionId: string, data: CreateAcademicYearDto): Promise<AcademicYear> {
    if (data.isCurrent) {
      return prisma.$transaction(async (tx) => {
        await tx.academicYear.updateMany({
          where: { institutionId, isCurrent: true },
          data: { isCurrent: false },
        });

        return tx.academicYear.create({
          data: {
            institutionId,
            name: data.name,
            startDate: data.startDate,
            endDate: data.endDate,
            isCurrent: true,
            isActive: data.isActive ?? true,
          },
        });
      });
    }

    return prisma.academicYear.create({
      data: {
        institutionId,
        name: data.name,
        startDate: data.startDate,
        endDate: data.endDate,
        isCurrent: false,
        isActive: data.isActive ?? true,
      },
    });
  }

  async findById(institutionId: string, id: string) {
    return prisma.academicYear.findFirst({
      where: {
        id,
        institutionId,
      },
      include: {
        _count: {
          select: {
            semesters: true,
            classSections: true,
            studentEnrollments: true,
          },
        },
      },
    });
  }

  async findByName(institutionId: string, name: string): Promise<AcademicYear | null> {
    return prisma.academicYear.findFirst({
      where: {
        institutionId,
        name,
      },
    });
  }

  async findAll(institutionId: string, query: AcademicYearQueryDto): Promise<PaginatedResult<AcademicYear>> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = {
      institutionId,
    };

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.isCurrent !== undefined) {
      where.isCurrent = query.isCurrent;
    }

    if (query.search) {
      where.name = { contains: query.search, mode: 'insensitive' };
    }

    const [total, data] = await Promise.all([
      prisma.academicYear.count({ where }),
      prisma.academicYear.findMany({
        where,
        skip,
        take: limit,
        orderBy: { startDate: 'desc' },
        include: {
          _count: {
            select: {
              semesters: true,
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

  async update(institutionId: string, id: string, data: UpdateAcademicYearDto): Promise<AcademicYear> {
    if (data.isCurrent) {
      return prisma.$transaction(async (tx) => {
        await tx.academicYear.updateMany({
          where: { institutionId, isCurrent: true, id: { not: id } },
          data: { isCurrent: false },
        });

        return tx.academicYear.update({
          where: { id },
          data,
        });
      });
    }

    return prisma.academicYear.update({
      where: { id },
      data,
    });
  }

  async setCurrent(institutionId: string, id: string): Promise<AcademicYear> {
    return prisma.$transaction(async (tx) => {
      await tx.academicYear.updateMany({
        where: { institutionId, isCurrent: true },
        data: { isCurrent: false },
      });

      return tx.academicYear.update({
        where: { id },
        data: { isCurrent: true, isActive: true },
      });
    });
  }

  async countDependents(institutionId: string, id: string): Promise<{ semesters: number; classSections: number; studentEnrollments: number }> {
    const [semesters, classSections, studentEnrollments] = await Promise.all([
      prisma.semester.count({ where: { academicYearId: id, institutionId } }),
      prisma.classSection.count({ where: { academicYearId: id, institutionId } }),
      prisma.studentEnrollment.count({ where: { academicYearId: id, institutionId } }),
    ]);
    return { semesters, classSections, studentEnrollments };
  }

  async delete(_institutionId: string, id: string): Promise<AcademicYear> {
    return prisma.academicYear.delete({
      where: { id },
    });
  }
}

export const academicYearRepository = new AcademicYearRepository();
