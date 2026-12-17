import { studentEnrollmentRepository, StudentEnrollmentRepository } from './student-enrollment.repository';
import {
  CreateStudentEnrollmentDto,
  UpdateStudentEnrollmentDto,
  UpdateEnrollmentStatusDto,
  StudentEnrollmentQueryDto,
} from './student-enrollment.validation';
import { classSectionRepository } from '../../academic/class-sections/class-section.repository';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../middleware/error-handler';
import { EnrollmentStatus } from '@prisma/client';

export class StudentEnrollmentService {
  constructor(private repo: StudentEnrollmentRepository = studentEnrollmentRepository) {}

  async createEnrollment(institutionId: string, data: CreateStudentEnrollmentDto) {
    // 1. Verify student membership exists in this institution and has role STUDENT
    const membership = await prisma.institutionMembership.findFirst({
      where: {
        id: data.studentMembershipId,
        institutionId,
      },
      include: {
        role: true,
      },
    });

    if (!membership) {
      throw AppError.notFound('Student membership not found in this institution', 'MEMBERSHIP_NOT_FOUND');
    }

    if (membership.role.code !== 'STUDENT') {
      throw AppError.badRequest(
        `Only members with role STUDENT can be enrolled (found role: ${membership.role.code})`,
        'INVALID_STUDENT_ROLE'
      );
    }

    if (membership.status !== 'ACTIVE') {
      throw AppError.badRequest('Student membership is not active', 'INACTIVE_MEMBERSHIP');
    }

    // 2. Verify class section exists and belongs to this institution
    const section = await classSectionRepository.findById(institutionId, data.classSectionId);
    if (!section) {
      throw AppError.notFound('Class section not found in this institution', 'SECTION_NOT_FOUND');
    }

    // 3. Resolve and validate hierarchy alignment
    const programId = data.programId ?? section.programId;
    const academicYearId = data.academicYearId ?? section.academicYearId;
    const semesterId = data.semesterId ?? section.semesterId;

    if (
      programId !== section.programId ||
      academicYearId !== section.academicYearId ||
      semesterId !== section.semesterId
    ) {
      throw AppError.badRequest(
        'Hierarchy mismatch: programId, academicYearId, and semesterId must match the class section hierarchy',
        'HIERARCHY_MISMATCH'
      );
    }

    // 4. Check if student already has an active enrollment in this semester
    const targetStatus = data.status ?? EnrollmentStatus.ACTIVE;
    if (targetStatus === EnrollmentStatus.ACTIVE) {
      const activeInSemester = await this.repo.findActiveByStudentAndSemester(
        institutionId,
        data.studentMembershipId,
        semesterId
      );
      if (activeInSemester) {
        throw AppError.conflict(
          'Student already has an active enrollment in this semester',
          'DUPLICATE_ACTIVE_ENROLLMENT'
        );
      }
    }

    // 5. Check if student is already enrolled in this section
    const existingSectionEnrollment = await this.repo.findBySectionAndStudent(
      institutionId,
      data.classSectionId,
      data.studentMembershipId
    );
    if (existingSectionEnrollment) {
      throw AppError.conflict(
        'Student is already enrolled in this class section',
        'DUPLICATE_SECTION_ENROLLMENT'
      );
    }

    // 6. Check if roll number is already assigned in this class section
    const existingRoll = await this.repo.findBySectionAndRollNumber(
      institutionId,
      data.classSectionId,
      data.rollNumber
    );
    if (existingRoll) {
      throw AppError.conflict(
        `Roll number "${data.rollNumber}" is already assigned in this class section`,
        'DUPLICATE_ROLL_NUMBER'
      );
    }

    return this.repo.create(institutionId, {
      ...data,
      programId,
      academicYearId,
      semesterId,
      status: targetStatus,
    });
  }

  async getEnrollmentById(institutionId: string, id: string) {
    const enrollment = await this.repo.findById(institutionId, id);
    if (!enrollment) {
      throw AppError.notFound('Student enrollment not found', 'ENROLLMENT_NOT_FOUND');
    }
    return enrollment;
  }

  async listEnrollments(institutionId: string, query: StudentEnrollmentQueryDto) {
    return this.repo.list(institutionId, query);
  }

  async getStudentHistory(institutionId: string, studentMembershipId: string) {
    const membership = await prisma.institutionMembership.findFirst({
      where: {
        id: studentMembershipId,
        institutionId,
      },
    });
    if (!membership) {
      throw AppError.notFound('Student membership not found in this institution', 'MEMBERSHIP_NOT_FOUND');
    }
    return this.repo.findHistoryByStudent(institutionId, studentMembershipId);
  }

  async updateEnrollment(institutionId: string, id: string, data: UpdateStudentEnrollmentDto) {
    const existing = await this.getEnrollmentById(institutionId, id);

    const targetSectionId = data.classSectionId ?? existing.classSectionId;
    const targetRollNumber = data.rollNumber ?? existing.rollNumber;

    if (data.classSectionId && data.classSectionId !== existing.classSectionId) {
      const section = await classSectionRepository.findById(institutionId, data.classSectionId);
      if (!section) {
        throw AppError.notFound('New class section not found in this institution', 'SECTION_NOT_FOUND');
      }

      const duplicateInSection = await this.repo.findBySectionAndStudent(
        institutionId,
        data.classSectionId,
        existing.studentMembershipId
      );
      if (duplicateInSection && duplicateInSection.id !== id) {
        throw AppError.conflict(
          'Student is already enrolled in the target class section',
          'DUPLICATE_SECTION_ENROLLMENT'
        );
      }
    }

    if (
      (data.rollNumber && data.rollNumber !== existing.rollNumber) ||
      (data.classSectionId && data.classSectionId !== existing.classSectionId)
    ) {
      const duplicateRoll = await this.repo.findBySectionAndRollNumber(
        institutionId,
        targetSectionId,
        targetRollNumber
      );
      if (duplicateRoll && duplicateRoll.id !== id) {
        throw AppError.conflict(
          `Roll number "${targetRollNumber}" is already assigned in target class section`,
          'DUPLICATE_ROLL_NUMBER'
        );
      }
    }

    return this.repo.update(institutionId, id, data);
  }

  async updateEnrollmentStatus(institutionId: string, id: string, data: UpdateEnrollmentStatusDto) {
    const existing = await this.getEnrollmentById(institutionId, id);

    if (data.status === EnrollmentStatus.ACTIVE && existing.status !== EnrollmentStatus.ACTIVE) {
      const activeInSemester = await this.repo.findActiveByStudentAndSemester(
        institutionId,
        existing.studentMembershipId,
        existing.semesterId
      );
      if (activeInSemester && activeInSemester.id !== id) {
        throw AppError.conflict(
          'Student already has an active enrollment in this semester',
          'DUPLICATE_ACTIVE_ENROLLMENT'
        );
      }
    }

    let completedAt = data.completedAt;
    if (completedAt === undefined) {
      if (
        data.status === EnrollmentStatus.COMPLETED ||
        data.status === EnrollmentStatus.WITHDRAWN ||
        data.status === EnrollmentStatus.PROMOTED ||
        data.status === EnrollmentStatus.DETAINED
      ) {
        completedAt = existing.completedAt ?? new Date();
      } else if (data.status === EnrollmentStatus.ACTIVE) {
        completedAt = null;
      }
    }

    return this.repo.updateStatus(institutionId, id, data.status, completedAt);
  }

  async deleteEnrollment(institutionId: string, id: string) {
    await this.getEnrollmentById(institutionId, id);

    const dependents = await this.repo.countDependents(institutionId, id);
    if (
      dependents.attendanceRecords > 0 ||
      dependents.verificationAttempts > 0 ||
      dependents.correctionRequests > 0
    ) {
      throw AppError.conflict(
        `Cannot delete student enrollment because it has associated records (${dependents.attendanceRecords} attendance record(s), ${dependents.verificationAttempts} verification attempt(s), ${dependents.correctionRequests} correction request(s)). Change enrollment status to WITHDRAWN or INACTIVE instead.`,
        'ENROLLMENT_HAS_DEPENDENTS'
      );
    }

    return this.repo.delete(institutionId, id);
  }
}

export const studentEnrollmentService = new StudentEnrollmentService();
