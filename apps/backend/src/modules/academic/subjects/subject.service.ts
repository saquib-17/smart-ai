import { subjectRepository, SubjectRepository } from './subject.repository';
import { CreateSubjectDto, UpdateSubjectDto, SubjectQueryDto } from './subject.validation';
import { departmentRepository } from '../departments/department.repository';
import { AppError } from '../../../middleware/error-handler';

export class SubjectService {
  constructor(private repo: SubjectRepository = subjectRepository) {}

  async createSubject(institutionId: string, data: CreateSubjectDto) {
    // 1. Verify referenced department exists in this institution
    const department = await departmentRepository.findById(institutionId, data.departmentId);
    if (!department) {
      throw AppError.badRequest('Referenced department does not exist in this institution', 'INVALID_DEPARTMENT_REFERENCE');
    }

    // 2. Verify unique subject code within institution
    const existing = await this.repo.findByCode(institutionId, data.code);
    if (existing) {
      throw AppError.conflict(`Subject with code "${data.code}" already exists in this institution`, 'DUPLICATE_SUBJECT_CODE');
    }

    return this.repo.create(institutionId, data);
  }

  async getSubjectById(institutionId: string, id: string) {
    const subject = await this.repo.findById(institutionId, id);
    if (!subject) {
      throw AppError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
    }
    return subject;
  }

  async listSubjects(institutionId: string, query: SubjectQueryDto) {
    return this.repo.findAll(institutionId, query);
  }

  async updateSubject(institutionId: string, id: string, data: UpdateSubjectDto) {
    await this.getSubjectById(institutionId, id);

    if (data.departmentId) {
      const department = await departmentRepository.findById(institutionId, data.departmentId);
      if (!department) {
        throw AppError.badRequest('Referenced department does not exist in this institution', 'INVALID_DEPARTMENT_REFERENCE');
      }
    }

    if (data.code) {
      const existing = await this.repo.findByCode(institutionId, data.code);
      if (existing && existing.id !== id) {
        throw AppError.conflict(`Subject with code "${data.code}" already exists in this institution`, 'DUPLICATE_SUBJECT_CODE');
      }
    }

    return this.repo.update(institutionId, id, data);
  }

  async deleteSubject(institutionId: string, id: string) {
    await this.getSubjectById(institutionId, id);

    const dependents = await this.repo.countDependents(institutionId, id);
    if (dependents.offerings > 0) {
      throw AppError.conflict(
        `Cannot delete subject because it has ${dependents.offerings} active or historical subject offering(s). Archive it instead by setting isActive to false.`,
        'SUBJECT_HAS_DEPENDENTS'
      );
    }

    return this.repo.delete(institutionId, id);
  }
}

export const subjectService = new SubjectService();
