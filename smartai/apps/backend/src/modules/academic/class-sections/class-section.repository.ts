import { prisma } from '../../../lib/prisma';
import { CreateClassSectionDto, UpdateClassSectionDto, ClassSectionQueryDto } from './class-section.validation';
import { PaginatedResult } from '../academic.types';
import { ClassSection } from '@prisma/client';

export class ClassSectionRepository {
  async create(
    institutionId: string,
    data: CreateClassSectionDto,
    programId: string,
    academicYearId: string
  ): Promise<ClassSection> {
    return prisma.classSection.create({
      data: {
        institutionId,
        semesterId: data.semesterId,
        programId,
        academicYearId,
        name: data.name,
        code: data.code,
        capacity: data.capacity ?? 60,
        isActive: data.isActive ?? true,
      },
      include: {
        program: { select: { id: true, name: true, code: true } },
        academicYear: { select: { id: true, name: true, isCurrent: true } },
        semester: { select: { id: true, name: true, semesterNumber: true, term: true } },
      },
    });
  }

  async findById(institutionId: string, id: string) {
    return prisma.classSection.findFirst({
      where: {
        id,
        institutionId,
      },
      include: {
        program: { select: { id: true, name: true, code: true } },
        academicYear: { select: { id: true, name: true, isCurrent: true } },
        semester: { select: { id: true, name: true, semesterNumber: true, term: true } },
        _count: {
          select: {
            studentEnrollments: true,
            subjectOfferings: true,
          },
        },
      },
    });
  }

  async findBySemesterAndName(semesterId: string, name: string): Promise<ClassSection | null> {
    return prisma.classSection.findFirst({
      where: {
        semesterId,
        name,
      },
    });
  }

  async findAll(institutionId: string, query: ClassSectionQueryDto): Promise<PaginatedResult<ClassSection>> {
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

    if (query.semesterId) {
      where.semesterId = query.semesterId;
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.classSection.count({ where }),
      prisma.classSection.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ academicYear: { startDate: 'desc' } }, { name: 'asc' }],
        include: {
          program: { select: { id: true, name: true, code: true } },
          academicYear: { select: { id: true, name: true, isCurrent: true } },
          semester: { select: { id: true, name: true, semesterNumber: true, term: true } },
          _count: {
            select: {
              studentEnrollments: true,
              subjectOfferings: true,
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

  async update(_institutionId: string, id: string, data: UpdateClassSectionDto): Promise<ClassSection> {
    return prisma.classSection.update({
      where: { id },
      data,
      include: {
        program: { select: { id: true, name: true, code: true } },
        academicYear: { select: { id: true, name: true, isCurrent: true } },
        semester: { select: { id: true, name: true, semesterNumber: true, term: true } },
      },
    });
  }

  async countDependents(institutionId: string, id: string): Promise<{ studentEnrollments: number; subjectOfferings: number }> {
    const [studentEnrollments, subjectOfferings] = await Promise.all([
      prisma.studentEnrollment.count({ where: { classSectionId: id, institutionId } }),
      prisma.subjectOffering.count({ where: { classSectionId: id, institutionId } }),
    ]);
    return { studentEnrollments, subjectOfferings };
  }

  async delete(_institutionId: string, id: string): Promise<ClassSection> {
    return prisma.classSection.delete({
      where: { id },
    });
  }
}

export const classSectionRepository = new ClassSectionRepository();
