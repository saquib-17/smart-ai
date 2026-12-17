import { classSectionRepository, ClassSectionRepository } from './class-section.repository';
import { CreateClassSectionDto, UpdateClassSectionDto, ClassSectionQueryDto } from './class-section.validation';
import { semesterRepository } from '../semesters/semester.repository';
import { AppError } from '../../../middleware/error-handler';

export class ClassSectionService {
  constructor(private repo: ClassSectionRepository = classSectionRepository) {}

  async createSection(institutionId: string, data: CreateClassSectionDto) {
    // 1. Verify referenced semester exists and belongs to this tenant
    const semester = await semesterRepository.findById(institutionId, data.semesterId);
    if (!semester) {
      throw AppError.badRequest('Referenced semester does not exist in this institution', 'INVALID_SEMESTER_REFERENCE');
    }

    // 2. Validate/derive programId and academicYearId
    const programId = data.programId || semester.programId;
    const academicYearId = data.academicYearId || semester.academicYearId;

    if (programId !== semester.programId) {
      throw AppError.badRequest(
        'Provided programId does not match the program assigned to the referenced semester',
        'MISMATCHED_PROGRAM_REFERENCE'
      );
    }

    if (academicYearId !== semester.academicYearId) {
      throw AppError.badRequest(
        'Provided academicYearId does not match the academic year assigned to the referenced semester',
        'MISMATCHED_ACADEMIC_YEAR_REFERENCE'
      );
    }

    // 3. Verify section name uniqueness per semester
    const existing = await this.repo.findBySemesterAndName(data.semesterId, data.name);
    if (existing) {
      throw AppError.conflict(
        `Class Section "${data.name}" already exists for this semester`,
        'DUPLICATE_SECTION_NAME'
      );
    }

    return this.repo.create(institutionId, data, programId, academicYearId);
  }

  async getSectionById(institutionId: string, id: string) {
    const section = await this.repo.findById(institutionId, id);
    if (!section) {
      throw AppError.notFound('Class Section not found', 'CLASS_SECTION_NOT_FOUND');
    }
    return section;
  }

  async listSections(institutionId: string, query: ClassSectionQueryDto) {
    return this.repo.findAll(institutionId, query);
  }

  async updateSection(institutionId: string, id: string, data: UpdateClassSectionDto) {
    const current = await this.getSectionById(institutionId, id);

    if (data.name) {
      const existing = await this.repo.findBySemesterAndName(current.semesterId, data.name);
      if (existing && existing.id !== id) {
        throw AppError.conflict(
          `Class Section "${data.name}" already exists for this semester`,
          'DUPLICATE_SECTION_NAME'
        );
      }
    }

    return this.repo.update(institutionId, id, data);
  }

  async deleteSection(institutionId: string, id: string) {
    await this.getSectionById(institutionId, id);

    const dependents = await this.repo.countDependents(institutionId, id);
    if (dependents.studentEnrollments > 0 || dependents.subjectOfferings > 0) {
      throw AppError.conflict(
        `Cannot delete class section because it has active dependencies (${dependents.studentEnrollments} student enrollment(s), ${dependents.subjectOfferings} subject offering(s)). Archive it instead by setting isActive to false.`,
        'SECTION_HAS_DEPENDENTS'
      );
    }

    return this.repo.delete(institutionId, id);
  }
}

export const classSectionService = new ClassSectionService();
