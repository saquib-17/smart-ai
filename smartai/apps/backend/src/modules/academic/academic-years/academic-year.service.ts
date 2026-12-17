import { academicYearRepository, AcademicYearRepository } from './academic-year.repository';
import { CreateAcademicYearDto, UpdateAcademicYearDto, AcademicYearQueryDto } from './academic-year.validation';
import { AppError } from '../../../middleware/error-handler';

export class AcademicYearService {
  constructor(private repo: AcademicYearRepository = academicYearRepository) {}

  async createAcademicYear(institutionId: string, data: CreateAcademicYearDto) {
    if (data.startDate >= data.endDate) {
      throw AppError.badRequest('startDate must be strictly before endDate', 'INVALID_DATE_RANGE');
    }

    const existing = await this.repo.findByName(institutionId, data.name);
    if (existing) {
      throw AppError.conflict(`Academic Year "${data.name}" already exists in this institution`, 'DUPLICATE_ACADEMIC_YEAR_NAME');
    }

    return this.repo.create(institutionId, data);
  }

  async getAcademicYearById(institutionId: string, id: string) {
    const year = await this.repo.findById(institutionId, id);
    if (!year) {
      throw AppError.notFound('Academic Year not found', 'ACADEMIC_YEAR_NOT_FOUND');
    }
    return year;
  }

  async listAcademicYears(institutionId: string, query: AcademicYearQueryDto) {
    return this.repo.findAll(institutionId, query);
  }

  async updateAcademicYear(institutionId: string, id: string, data: UpdateAcademicYearDto) {
    const current = await this.getAcademicYearById(institutionId, id);

    const effectiveStart = data.startDate ?? current.startDate;
    const effectiveEnd = data.endDate ?? current.endDate;
    if (effectiveStart >= effectiveEnd) {
      throw AppError.badRequest('startDate must be strictly before endDate', 'INVALID_DATE_RANGE');
    }

    if (data.name) {
      const existing = await this.repo.findByName(institutionId, data.name);
      if (existing && existing.id !== id) {
        throw AppError.conflict(`Academic Year "${data.name}" already exists in this institution`, 'DUPLICATE_ACADEMIC_YEAR_NAME');
      }
    }

    return this.repo.update(institutionId, id, data);
  }

  async setCurrentAcademicYear(institutionId: string, id: string) {
    await this.getAcademicYearById(institutionId, id);
    return this.repo.setCurrent(institutionId, id);
  }

  async deleteAcademicYear(institutionId: string, id: string) {
    await this.getAcademicYearById(institutionId, id);

    const dependents = await this.repo.countDependents(institutionId, id);
    if (dependents.semesters > 0 || dependents.classSections > 0 || dependents.studentEnrollments > 0) {
      throw AppError.conflict(
        `Cannot delete academic year because it has active dependencies (${dependents.semesters} semester(s), ${dependents.classSections} section(s), ${dependents.studentEnrollments} student enrollment(s)). Archive it instead by setting isActive to false.`,
        'ACADEMIC_YEAR_HAS_DEPENDENTS'
      );
    }

    return this.repo.delete(institutionId, id);
  }
}

export const academicYearService = new AcademicYearService();
