import { semesterRepository, SemesterRepository } from './semester.repository';
import { CreateSemesterDto, UpdateSemesterDto, SemesterQueryDto } from './semester.validation';
import { programRepository } from '../programs/program.repository';
import { academicYearRepository } from '../academic-years/academic-year.repository';
import { AppError } from '../../../middleware/error-handler';

export class SemesterService {
  constructor(private repo: SemesterRepository = semesterRepository) {}

  async createSemester(institutionId: string, data: CreateSemesterDto) {
    // 1. Verify program exists and belongs to this tenant
    const program = await programRepository.findById(institutionId, data.programId);
    if (!program) {
      throw AppError.badRequest('Referenced program does not exist in this institution', 'INVALID_PROGRAM_REFERENCE');
    }

    // 2. Verify academic year exists and belongs to this tenant
    const academicYear = await academicYearRepository.findById(institutionId, data.academicYearId);
    if (!academicYear) {
      throw AppError.badRequest('Referenced academic year does not exist in this institution', 'INVALID_ACADEMIC_YEAR_REFERENCE');
    }

    // 3. Verify semester number within program bounds
    if (data.semesterNumber > program.totalSemesters) {
      throw AppError.badRequest(
        `semesterNumber (${data.semesterNumber}) exceeds program totalSemesters (${program.totalSemesters})`,
        'SEMESTER_NUMBER_OUT_OF_BOUNDS'
      );
    }

    // 4. Verify unique constraint: program + academic year + semesterNumber
    const existing = await this.repo.findByProgramYearNumber(data.programId, data.academicYearId, data.semesterNumber);
    if (existing) {
      throw AppError.conflict(
        `Semester ${data.semesterNumber} already exists for this program and academic year`,
        'DUPLICATE_SEMESTER'
      );
    }

    return this.repo.create(institutionId, data);
  }

  async getSemesterById(institutionId: string, id: string) {
    const semester = await this.repo.findById(institutionId, id);
    if (!semester) {
      throw AppError.notFound('Semester not found', 'SEMESTER_NOT_FOUND');
    }
    return semester;
  }

  async listSemesters(institutionId: string, query: SemesterQueryDto) {
    return this.repo.findAll(institutionId, query);
  }

  async updateSemester(institutionId: string, id: string, data: UpdateSemesterDto) {
    const current = await this.getSemesterById(institutionId, id);

    const programId = data.programId ?? current.programId;
    const academicYearId = data.academicYearId ?? current.academicYearId;
    const semesterNumber = data.semesterNumber ?? current.semesterNumber;

    if (data.programId) {
      const program = await programRepository.findById(institutionId, data.programId);
      if (!program) {
        throw AppError.badRequest('Referenced program does not exist in this institution', 'INVALID_PROGRAM_REFERENCE');
      }
    }

    if (data.academicYearId) {
      const academicYear = await academicYearRepository.findById(institutionId, data.academicYearId);
      if (!academicYear) {
        throw AppError.badRequest('Referenced academic year does not exist in this institution', 'INVALID_ACADEMIC_YEAR_REFERENCE');
      }
    }

    if (data.programId || data.academicYearId || data.semesterNumber) {
      const existing = await this.repo.findByProgramYearNumber(programId, academicYearId, semesterNumber);
      if (existing && existing.id !== id) {
        throw AppError.conflict(
          `Semester ${semesterNumber} already exists for this program and academic year`,
          'DUPLICATE_SEMESTER'
        );
      }
    }

    return this.repo.update(institutionId, id, data);
  }

  async deleteSemester(institutionId: string, id: string) {
    await this.getSemesterById(institutionId, id);

    const dependents = await this.repo.countDependents(institutionId, id);
    if (dependents.classSections > 0 || dependents.studentEnrollments > 0) {
      throw AppError.conflict(
        `Cannot delete semester because it has active dependencies (${dependents.classSections} section(s), ${dependents.studentEnrollments} student enrollment(s)). Archive it instead by setting isActive to false.`,
        'SEMESTER_HAS_DEPENDENTS'
      );
    }

    return this.repo.delete(institutionId, id);
  }
}

export const semesterService = new SemesterService();
