import { prisma } from '../../../lib/prisma';
import { CreateSubjectDto, UpdateSubjectDto, SubjectQueryDto } from './subject.validation';
import { PaginatedResult } from '../academic.types';
import { Subject } from '@prisma/client';

export class SubjectRepository {
  async create(institutionId: string, data: CreateSubjectDto): Promise<Subject> {
    return prisma.subject.create({
      data: {
        institutionId,
        departmentId: data.departmentId,
        name: data.name,
        code: data.code,
        description: data.description,
        credits: data.credits ?? 4,
        type: data.type,
        isActive: data.isActive ?? true,
      },
      include: {
        department: { select: { id: true, name: true, code: true } },
      },
    });
  }

  async findById(institutionId: string, id: string) {
    return prisma.subject.findFirst({
      where: {
        id,
        institutionId,
      },
      include: {
        department: { select: { id: true, name: true, code: true } },
        _count: {
          select: {
            offerings: true,
          },
        },
      },
    });
  }

  async findByCode(institutionId: string, code: string): Promise<Subject | null> {
    return prisma.subject.findFirst({
      where: {
        institutionId,
        code,
      },
    });
  }

  async findAll(institutionId: string, query: SubjectQueryDto): Promise<PaginatedResult<Subject>> {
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

    if (query.type) {
      where.type = query.type;
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.subject.count({ where }),
      prisma.subject.findMany({
        where,
        skip,
        take: limit,
        orderBy: { code: 'asc' },
        include: {
          department: { select: { id: true, name: true, code: true } },
          _count: {
            select: {
              offerings: true,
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

  async update(_institutionId: string, id: string, data: UpdateSubjectDto): Promise<Subject> {
    return prisma.subject.update({
      where: { id },
      data,
      include: {
        department: { select: { id: true, name: true, code: true } },
      },
    });
  }

  async countDependents(institutionId: string, id: string): Promise<{ offerings: number }> {
    const offerings = await prisma.subjectOffering.count({
      where: { subjectId: id, institutionId },
    });
    return { offerings };
  }

  async delete(_institutionId: string, id: string): Promise<Subject> {
    return prisma.subject.delete({
      where: { id },
    });
  }
}

export const subjectRepository = new SubjectRepository();
