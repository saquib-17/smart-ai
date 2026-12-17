import { prisma } from '../../../lib/prisma';
import { CreateProgramDto, UpdateProgramDto, ProgramQueryDto } from './program.validation';
import { PaginatedResult } from '../academic.types';
import { Program } from '@prisma/client';

export class ProgramRepository {
  async create(institutionId: string, data: CreateProgramDto): Promise<Program> {
    return prisma.program.create({
      data: {
        institutionId,
        departmentId: data.departmentId,
        name: data.name,
        code: data.code,
        degreeType: data.degreeType,
        durationYears: data.durationYears ?? 2,
        totalSemesters: data.totalSemesters ?? 4,
        description: data.description,
        isActive: data.isActive ?? true,
      },
      include: {
        department: {
          select: { id: true, name: true, code: true },
        },
      },
    });
  }

  async findById(institutionId: string, id: string) {
    return prisma.program.findFirst({
      where: {
        id,
        institutionId,
      },
      include: {
        department: {
          select: { id: true, name: true, code: true },
        },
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

  async findByCode(institutionId: string, code: string): Promise<Program | null> {
    return prisma.program.findFirst({
      where: {
        institutionId,
        code,
      },
    });
  }

  async findAll(institutionId: string, query: ProgramQueryDto): Promise<PaginatedResult<Program>> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = {
      institutionId,
    };

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.departmentId) {
      where.departmentId = query.departmentId;
    }

    if (query.degreeType) {
      where.degreeType = query.degreeType;
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.program.count({ where }),
      prisma.program.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: {
          department: {
            select: { id: true, name: true, code: true },
          },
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

  async update(_institutionId: string, id: string, data: UpdateProgramDto): Promise<Program> {
    return prisma.program.update({
      where: {
        id,
      },
      data,
      include: {
        department: {
          select: { id: true, name: true, code: true },
        },
      },
    });
  }

  async countDependents(institutionId: string, id: string): Promise<{ semesters: number; classSections: number; studentEnrollments: number }> {
    const [semesters, classSections, studentEnrollments] = await Promise.all([
      prisma.semester.count({ where: { programId: id, institutionId } }),
      prisma.classSection.count({ where: { programId: id, institutionId } }),
      prisma.studentEnrollment.count({ where: { programId: id, institutionId } }),
    ]);
    return { semesters, classSections, studentEnrollments };
  }

  async delete(_institutionId: string, id: string): Promise<Program> {
    return prisma.program.delete({
      where: {
        id,
      },
    });
  }
}

export const programRepository = new ProgramRepository();
