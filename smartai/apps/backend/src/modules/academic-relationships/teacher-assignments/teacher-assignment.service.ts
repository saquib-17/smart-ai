import { teacherAssignmentRepository, TeacherAssignmentRepository } from './teacher-assignment.repository';
import {
  CreateTeacherAssignmentDto,
  UpdateTeacherAssignmentDto,
  UpdateAssignmentStatusDto,
  TeacherAssignmentQueryDto,
} from './teacher-assignment.validation';
import { subjectOfferingRepository } from '../subject-offerings/subject-offering.repository';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../middleware/error-handler';
import { AssignmentStatus } from '@prisma/client';

export const ALLOWED_TEACHER_ROLES = [
  'TEACHER',
  'PROFESSOR',
  'ASSOCIATE_PROFESSOR',
  'ASSISTANT_PROFESSOR',
  'ADJUNCT_FACULTY',
  'LAB_INSTRUCTOR',
  'TEACHING_ASSISTANT',
];

export class TeacherAssignmentService {
  constructor(private repo: TeacherAssignmentRepository = teacherAssignmentRepository) {}

  async createAssignment(institutionId: string, data: CreateTeacherAssignmentDto) {
    // 1. Verify subject offering exists and belongs to this institution
    const offering = await subjectOfferingRepository.findById(institutionId, data.subjectOfferingId);
    if (!offering) {
      throw AppError.notFound('Subject offering not found in this institution', 'OFFERING_NOT_FOUND');
    }

    // 2. Verify teacher membership exists in this institution
    const membership = await prisma.institutionMembership.findFirst({
      where: {
        id: data.teacherMembershipId,
        institutionId,
      },
      include: {
        role: true,
      },
    });

    if (!membership) {
      throw AppError.notFound('Teacher membership not found in this institution', 'MEMBERSHIP_NOT_FOUND');
    }

    if (membership.role.code === 'STUDENT') {
      throw AppError.badRequest(
        'Students cannot be assigned as teachers to subject offerings',
        'INVALID_TEACHER_ROLE'
      );
    }

    if (membership.role.code === 'INSTITUTION_ADMIN') {
      throw AppError.badRequest(
        'Institution Admins cannot be assigned as teachers to subject offerings',
        'INVALID_TEACHER_ROLE'
      );
    }

    if (!ALLOWED_TEACHER_ROLES.includes(membership.role.code)) {
      throw AppError.badRequest(
        `Role "${membership.role.code}" is not authorized for instructional teaching assignments`,
        'INVALID_TEACHER_ROLE'
      );
    }

    if (membership.status !== 'ACTIVE') {
      throw AppError.badRequest('Teacher membership is not active', 'INACTIVE_MEMBERSHIP');
    }

    // 3. Verify teacher is not already assigned to this offering
    const existing = await this.repo.findByOfferingAndTeacher(
      institutionId,
      data.subjectOfferingId,
      data.teacherMembershipId
    );
    if (existing) {
      throw AppError.conflict(
        'Teacher is already assigned to this subject offering',
        'DUPLICATE_TEACHER_ASSIGNMENT'
      );
    }

    return this.repo.create(institutionId, data);
  }

  async getAssignmentById(institutionId: string, id: string) {
    const assignment = await this.repo.findById(institutionId, id);
    if (!assignment) {
      throw AppError.notFound('Teacher assignment not found', 'ASSIGNMENT_NOT_FOUND');
    }
    return assignment;
  }

  async listAssignments(institutionId: string, query: TeacherAssignmentQueryDto) {
    return this.repo.list(institutionId, query);
  }

  async getAssignmentsByTeacher(institutionId: string, teacherMembershipId: string) {
    const membership = await prisma.institutionMembership.findFirst({
      where: {
        id: teacherMembershipId,
        institutionId,
      },
    });
    if (!membership) {
      throw AppError.notFound('Teacher membership not found in this institution', 'MEMBERSHIP_NOT_FOUND');
    }
    return this.repo.findByTeacher(institutionId, teacherMembershipId);
  }

  async getAssignmentsByOffering(institutionId: string, subjectOfferingId: string) {
    const offering = await subjectOfferingRepository.findById(institutionId, subjectOfferingId);
    if (!offering) {
      throw AppError.notFound('Subject offering not found in this institution', 'OFFERING_NOT_FOUND');
    }
    return this.repo.findByOffering(institutionId, subjectOfferingId);
  }

  async updateAssignment(institutionId: string, id: string, data: UpdateTeacherAssignmentDto) {
    const existing = await this.getAssignmentById(institutionId, id);
    return this.repo.update(institutionId, id, existing.subjectOfferingId, data);
  }

  async updateAssignmentStatus(
    institutionId: string,
    id: string,
    data: UpdateAssignmentStatusDto
  ) {
    const existing = await this.getAssignmentById(institutionId, id);

    let endDate = data.endDate;
    if (endDate === undefined) {
      if (
        data.status === AssignmentStatus.COMPLETED ||
        data.status === AssignmentStatus.TRANSFERRED
      ) {
        endDate = existing.endDate ?? new Date();
      } else if (data.status === AssignmentStatus.ACTIVE) {
        endDate = null;
      }
    }

    return this.repo.updateStatus(institutionId, id, data.status, endDate);
  }

  async deleteAssignment(institutionId: string, id: string) {
    await this.getAssignmentById(institutionId, id);

    const dependents = await this.repo.countDependents(institutionId, id);
    if (dependents.attendanceSessions > 0) {
      throw AppError.conflict(
        `Cannot delete teacher assignment because it has active dependencies (${dependents.attendanceSessions} attendance session(s)). Complete or transfer the assignment instead.`,
        'ASSIGNMENT_HAS_DEPENDENTS'
      );
    }

    return this.repo.delete(institutionId, id);
  }
}

export const teacherAssignmentService = new TeacherAssignmentService();
