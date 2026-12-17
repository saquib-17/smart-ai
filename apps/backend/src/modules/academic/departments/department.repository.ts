import { prisma } from '../../../lib/prisma';
import { CreateDepartmentDto, UpdateDepartmentDto, DepartmentQueryDto } from './department.validation';
import { PaginatedResult } from '../academic.types';
import { Department } from '@prisma/client';

export class DepartmentRepository {
  async create(institutionId: string, data: CreateDepartmentDto): Promise<Department> {
    return prisma.department.create({
      data: {
        institutionId,
        name: data.name,
        code: data.code,
        description: data.description,
        isActive: data.isActive ?? true,
      },
    });
  }

  async findById(institutionId: string, id: string) {
    return prisma.department.findFirst({
      where: {
        id,
        institutionId,
        deletedAt: null,
      },
      include: {
        _count: {
          select: {
            programs: true,
            subjects: true,
          },
        },
      },
    });
  }

  async findByCode(institutionId: string, code: string): Promise<Department | null> {
    return prisma.department.findFirst({
      where: {
        institutionId,
        code,
        deletedAt: null,
      },
    });
  }

  async findAll(institutionId: string, query: DepartmentQueryDto): Promise<PaginatedResult<Department>> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = {
      institutionId,
      deletedAt: null,
    };

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.department.count({ where }),
      prisma.department.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: {
          _count: {
            select: {
              programs: true,
              subjects: true,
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

  async update(_institutionId: string, id: string, data: UpdateDepartmentDto): Promise<Department> {
    return prisma.department.update({
      where: {
        id,
      },
      data,
    });
  }

  async countDependents(institutionId: string, id: string): Promise<{ programs: number; subjects: number }> {
    const [programs, subjects] = await Promise.all([
      prisma.program.count({ where: { departmentId: id, institutionId } }),
      prisma.subject.count({ where: { departmentId: id, institutionId } }),
    ]);
    return { programs, subjects };
  }

  async delete(_institutionId: string, id: string): Promise<Department> {
    return prisma.department.delete({
      where: {
        id,
      },
    });
  }
}

export const departmentRepository = new DepartmentRepository();
