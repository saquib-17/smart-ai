import { prisma } from '../../../lib/prisma';
import { CreateClassroomDto, UpdateClassroomDto, ClassroomQueryDto } from './classroom.validation';
import { PaginatedResult } from '../academic.types';
import { Classroom } from '@prisma/client';

export class ClassroomRepository {
  async create(institutionId: string, data: CreateClassroomDto): Promise<Classroom> {
    return prisma.classroom.create({
      data: {
        institutionId,
        name: data.name,
        code: data.code,
        building: data.building,
        floor: data.floor,
        roomNumber: data.roomNumber,
        capacity: data.capacity ?? 60,
        latitude: data.latitude,
        longitude: data.longitude,
        geofenceRadius: data.geofenceRadius ?? 35.0,
        type: data.type,
        isActive: data.isActive ?? true,
      },
    });
  }

  async findById(institutionId: string, id: string) {
    return prisma.classroom.findFirst({
      where: {
        id,
        institutionId,
      },
      include: {
        _count: {
          select: {
            attendanceSessions: true,
          },
        },
      },
    });
  }

  async findByCode(institutionId: string, code: string): Promise<Classroom | null> {
    return prisma.classroom.findFirst({
      where: {
        institutionId,
        code,
      },
    });
  }

  async findAll(institutionId: string, query: ClassroomQueryDto): Promise<PaginatedResult<Classroom>> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = {
      institutionId,
    };

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.building) {
      where.building = { contains: query.building, mode: 'insensitive' };
    }

    if (query.type) {
      where.type = query.type;
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
        { building: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.classroom.count({ where }),
      prisma.classroom.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: {
          _count: {
            select: {
              attendanceSessions: true,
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

  async update(_institutionId: string, id: string, data: UpdateClassroomDto): Promise<Classroom> {
    return prisma.classroom.update({
      where: { id },
      data,
    });
  }

  async countDependents(institutionId: string, id: string): Promise<{ attendanceSessions: number }> {
    const attendanceSessions = await prisma.attendanceSession.count({
      where: { classroomId: id, institutionId },
    });
    return { attendanceSessions };
  }

  async delete(_institutionId: string, id: string): Promise<Classroom> {
    return prisma.classroom.delete({
      where: { id },
    });
  }
}

export const classroomRepository = new ClassroomRepository();
