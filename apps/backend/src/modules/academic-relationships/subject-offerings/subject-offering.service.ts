import { subjectOfferingRepository, SubjectOfferingRepository } from './subject-offering.repository';
import {
  CreateSubjectOfferingDto,
  UpdateSubjectOfferingDto,
  SubjectOfferingQueryDto,
} from './subject-offering.validation';
import { subjectRepository } from '../../academic/subjects/subject.repository';
import { classSectionRepository } from '../../academic/class-sections/class-section.repository';
import { AppError } from '../../../middleware/error-handler';
import { OfferingStatus } from '@prisma/client';

export class SubjectOfferingService {
  constructor(private repo: SubjectOfferingRepository = subjectOfferingRepository) {}

  async createOffering(institutionId: string, data: CreateSubjectOfferingDto) {
    // 1. Verify subject exists and belongs to this institution
    const subject = await subjectRepository.findById(institutionId, data.subjectId);
    if (!subject) {
      throw AppError.notFound('Subject not found in this institution', 'SUBJECT_NOT_FOUND');
    }

    // 2. Verify class section exists and belongs to this institution
    const section = await classSectionRepository.findById(institutionId, data.classSectionId);
    if (!section) {
      throw AppError.notFound('Class section not found in this institution', 'SECTION_NOT_FOUND');
    }

    // 3. Verify offering does not already exist
    const existing = await this.repo.findBySubjectAndSection(
      institutionId,
      data.subjectId,
      data.classSectionId
    );
    if (existing) {
      throw AppError.conflict(
        'Subject offering already exists for this subject and class section',
        'DUPLICATE_SUBJECT_OFFERING'
      );
    }

    return this.repo.create(institutionId, data);
  }

  async getOfferingById(institutionId: string, id: string) {
    const offering = await this.repo.findById(institutionId, id);
    if (!offering) {
      throw AppError.notFound('Subject offering not found', 'OFFERING_NOT_FOUND');
    }
    return offering;
  }

  async listOfferings(institutionId: string, query: SubjectOfferingQueryDto) {
    return this.repo.list(institutionId, query);
  }

  async getOfferingsBySection(institutionId: string, classSectionId: string) {
    const section = await classSectionRepository.findById(institutionId, classSectionId);
    if (!section) {
      throw AppError.notFound('Class section not found in this institution', 'SECTION_NOT_FOUND');
    }
    return this.repo.findBySection(institutionId, classSectionId);
  }

  async getOfferingsBySubject(institutionId: string, subjectId: string) {
    const subject = await subjectRepository.findById(institutionId, subjectId);
    if (!subject) {
      throw AppError.notFound('Subject not found in this institution', 'SUBJECT_NOT_FOUND');
    }
    return this.repo.findBySubject(institutionId, subjectId);
  }

  async updateOffering(institutionId: string, id: string, data: UpdateSubjectOfferingDto) {
    await this.getOfferingById(institutionId, id);
    return this.repo.update(institutionId, id, data);
  }

  async updateOfferingStatus(institutionId: string, id: string, status: OfferingStatus) {
    await this.getOfferingById(institutionId, id);
    return this.repo.updateStatus(institutionId, id, status);
  }

  async deleteOffering(institutionId: string, id: string) {
    await this.getOfferingById(institutionId, id);

    const dependents = await this.repo.countDependents(institutionId, id);
    if (dependents.teacherAssignments > 0 || dependents.attendanceSessions > 0) {
      throw AppError.conflict(
        `Cannot delete subject offering because it has active dependencies (${dependents.teacherAssignments} teacher assignment(s), ${dependents.attendanceSessions} attendance session(s)). Cancel or complete the offering instead.`,
        'OFFERING_HAS_DEPENDENTS'
      );
    }

    return this.repo.delete(institutionId, id);
  }
}

export const subjectOfferingService = new SubjectOfferingService();
