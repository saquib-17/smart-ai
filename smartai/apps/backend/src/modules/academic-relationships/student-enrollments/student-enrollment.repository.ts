import { prisma } from '../../../lib/prisma';
import { StudentEnrollment, Prisma, EnrollmentStatus } from '@prisma/client';
import {
  CreateStudentEnrollmentDto,
  UpdateStudentEnrollmentDto,
  StudentEnrollmentQueryDto,
} from './student-enrollment.validation';
import { PaginatedResult } from '../academic-relationships.types';

const defaultInclude = {
  studentMembership: {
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
  program: {
    select: {
      id: true,
      name: true,
      code: true,
      degreeType: true,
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
  classSection: {
    select: {
      id: true,
      name: true,
      capacity: true,
    },
  },
};

export class StudentEnrollmentRepository {
  async create(
    institutionId: string,
    data: CreateStudentEnrollmentDto & {
      programId: string;
      academicYearId: string;
      semesterId: string;
    }
  ): Promise<StudentEnrollment> {
    return prisma.studentEnrollment.create({
      data: {
        institutionId,
        studentMembershipId: data.studentMembershipId,
        programId: data.programId,
        academicYearId: data.academicYearId,
        semesterId: data.semesterId,
        classSectionId: data.classSectionId,
        rollNumber: data.rollNumber,
        status: data.status,
        enrolledAt: data.enrolledAt ?? new Date(),
      },
      include: defaultInclude,
    });
  }

  async findById(institutionId: string, id: string): Promise<StudentEnrollment | null> {
    return prisma.studentEnrollment.findFirst({
      where: {
        id,
        institutionId,
      },
      include: defaultInclude,
    });
  }

  async findActiveByStudentAndSemester(
    institutionId: string,
    studentMembershipId: string,
    semesterId: string
  ): Promise<StudentEnrollment | null> {
    return prisma.studentEnrollment.findFirst({
      where: {
        institutionId,
        studentMembershipId,
        semesterId,
        status: EnrollmentStatus.ACTIVE,
      },
    });
  }

  async findBySectionAndStudent(
    institutionId: string,
    classSectionId: string,
    studentMembershipId: string
  ): Promise<StudentEnrollment | null> {
    return prisma.studentEnrollment.findFirst({
      where: {
        institutionId,
        classSectionId,
        studentMembershipId,
      },
    });
  }

  async findBySectionAndRollNumber(
    institutionId: string,
    classSectionId: string,
    rollNumber: string
  ): Promise<StudentEnrollment | null> {
    return prisma.studentEnrollment.findFirst({
      where: {
        institutionId,
        classSectionId,
        rollNumber,
      },
    });
  }

  async list(
    institutionId: string,
    query: StudentEnrollmentQueryDto
  ): Promise<PaginatedResult<StudentEnrollment>> {
    const page = Number(query.page) || 1;
    const limit = Math.min(Number(query.limit) || 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.StudentEnrollmentWhereInput = {
      institutionId,
      ...(query.studentMembershipId && { studentMembershipId: query.studentMembershipId }),
      ...(query.programId && { programId: query.programId }),
      ...(query.academicYearId && { academicYearId: query.academicYearId }),
      ...(query.semesterId && { semesterId: query.semesterId }),
      ...(query.classSectionId && { classSectionId: query.classSectionId }),
      ...(query.status && { status: query.status }),
      ...(query.search && {
        OR: [
          { rollNumber: { contains: query.search, mode: 'insensitive' } },
          {
            studentMembership: {
              user: {
                OR: [
                  { firstName: { contains: query.search, mode: 'insensitive' } },
                  { lastName: { contains: query.search, mode: 'insensitive' } },
                  { email: { contains: query.search, mode: 'insensitive' } },
                ],
              },
            },
          },
        ],
      }),
    };

    const [total, data] = await Promise.all([
      prisma.studentEnrollment.count({ where }),
      prisma.studentEnrollment.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ enrolledAt: 'desc' }, { createdAt: 'desc' }],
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

  async findHistoryByStudent(
    institutionId: string,
    studentMembershipId: string
  ): Promise<StudentEnrollment[]> {
    return prisma.studentEnrollment.findMany({
      where: {
        institutionId,
        studentMembershipId,
      },
      orderBy: [{ enrolledAt: 'desc' }, { createdAt: 'desc' }],
      include: defaultInclude,
    });
  }

  async update(
    _institutionId: string,
    id: string,
    data: UpdateStudentEnrollmentDto
  ): Promise<StudentEnrollment> {
    return prisma.studentEnrollment.update({
      where: { id },
      data,
      include: defaultInclude,
    });
  }

  async updateStatus(
    _institutionId: string,
    id: string,
    status: EnrollmentStatus,
    completedAt?: Date | null
  ): Promise<StudentEnrollment> {
    return prisma.studentEnrollment.update({
      where: { id },
      data: {
        status,
        ...(completedAt !== undefined && { completedAt }),
      },
      include: defaultInclude,
    });
  }

  async countDependents(
    institutionId: string,
    id: string
  ): Promise<{ attendanceRecords: number; verificationAttempts: number; correctionRequests: number }> {
    const [attendanceRecords, verificationAttempts, correctionRequests] = await Promise.all([
      prisma.attendanceRecord.count({ where: { studentEnrollmentId: id, institutionId } }),
      prisma.verificationAttempt.count({ where: { studentEnrollmentId: id, institutionId } }),
      prisma.attendanceCorrectionRequest.count({ where: { studentEnrollmentId: id, institutionId } }),
    ]);
    return { attendanceRecords, verificationAttempts, correctionRequests };
  }

  async delete(_institutionId: string, id: string): Promise<StudentEnrollment> {
    return prisma.studentEnrollment.delete({
      where: { id },
    });
  }
}

export const studentEnrollmentRepository = new StudentEnrollmentRepository();
