import { programRepository, ProgramRepository } from './program.repository';
import { CreateProgramDto, UpdateProgramDto, ProgramQueryDto } from './program.validation';
import { departmentRepository } from '../departments/department.repository';
import { AppError } from '../../../middleware/error-handler';

export class ProgramService {
  constructor(private repo: ProgramRepository = programRepository) {}

  async createProgram(institutionId: string, data: CreateProgramDto) {
    // 1. Verify referenced department exists and belongs to this institution
    const department = await departmentRepository.findById(institutionId, data.departmentId);
    if (!department) {
      throw AppError.badRequest('Referenced department does not exist in this institution', 'INVALID_DEPARTMENT_REFERENCE');
    }

    // 2. Check unique code
    const existing = await this.repo.findByCode(institutionId, data.code);
    if (existing) {
      throw AppError.conflict(`Program with code "${data.code}" already exists in this institution`, 'DUPLICATE_PROGRAM_CODE');
    }

    return this.repo.create(institutionId, data);
  }

  async getProgramById(institutionId: string, id: string) {
    const program = await this.repo.findById(institutionId, id);
    if (!program) {
      throw AppError.notFound('Program not found', 'PROGRAM_NOT_FOUND');
    }
    return program;
  }

  async listPrograms(institutionId: string, query: ProgramQueryDto) {
    return this.repo.findAll(institutionId, query);
  }

  async updateProgram(institutionId: string, id: string, data: UpdateProgramDto) {
    await this.getProgramById(institutionId, id);

    if (data.departmentId) {
      const department = await departmentRepository.findById(institutionId, data.departmentId);
      if (!department) {
        throw AppError.badRequest('Referenced department does not exist in this institution', 'INVALID_DEPARTMENT_REFERENCE');
      }
    }

    if (data.code) {
      const existing = await this.repo.findByCode(institutionId, data.code);
      if (existing && existing.id !== id) {
        throw AppError.conflict(`Program with code "${data.code}" already exists in this institution`, 'DUPLICATE_PROGRAM_CODE');
      }
    }

    return this.repo.update(institutionId, id, data);
  }

  async deleteProgram(institutionId: string, id: string) {
    await this.getProgramById(institutionId, id);

    const dependents = await this.repo.countDependents(institutionId, id);
    if (dependents.semesters > 0 || dependents.classSections > 0 || dependents.studentEnrollments > 0) {
      throw AppError.conflict(
        `Cannot delete program because it has active dependencies (${dependents.semesters} semester(s), ${dependents.classSections} section(s), ${dependents.studentEnrollments} student enrollment(s)). Archive it instead by setting isActive to false.`,
        'PROGRAM_HAS_DEPENDENTS'
      );
    }

    return this.repo.delete(institutionId, id);
  }
}

export const programService = new ProgramService();
