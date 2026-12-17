import { departmentRepository, DepartmentRepository } from './department.repository';
import { CreateDepartmentDto, UpdateDepartmentDto, DepartmentQueryDto } from './department.validation';
import { AppError } from '../../../middleware/error-handler';

export class DepartmentService {
  constructor(private repo: DepartmentRepository = departmentRepository) {}

  async createDepartment(institutionId: string, data: CreateDepartmentDto) {
    const existing = await this.repo.findByCode(institutionId, data.code);
    if (existing) {
      throw AppError.conflict(`Department with code "${data.code}" already exists in this institution`, 'DUPLICATE_DEPARTMENT_CODE');
    }
    return this.repo.create(institutionId, data);
  }

  async getDepartmentById(institutionId: string, id: string) {
    const department = await this.repo.findById(institutionId, id);
    if (!department) {
      throw AppError.notFound('Department not found', 'DEPARTMENT_NOT_FOUND');
    }
    return department;
  }

  async listDepartments(institutionId: string, query: DepartmentQueryDto) {
    return this.repo.findAll(institutionId, query);
  }

  async updateDepartment(institutionId: string, id: string, data: UpdateDepartmentDto) {
    await this.getDepartmentById(institutionId, id);

    if (data.code) {
      const existing = await this.repo.findByCode(institutionId, data.code);
      if (existing && existing.id !== id) {
        throw AppError.conflict(`Department with code "${data.code}" already exists in this institution`, 'DUPLICATE_DEPARTMENT_CODE');
      }
    }

    return this.repo.update(institutionId, id, data);
  }

  async deleteDepartment(institutionId: string, id: string) {
    await this.getDepartmentById(institutionId, id);

    const dependents = await this.repo.countDependents(institutionId, id);
    if (dependents.programs > 0 || dependents.subjects > 0) {
      throw AppError.conflict(
        `Cannot delete department because it has ${dependents.programs} program(s) and ${dependents.subjects} subject(s) associated with it. Archive it instead by setting isActive to false.`,
        'DEPARTMENT_HAS_DEPENDENTS'
      );
    }

    return this.repo.delete(institutionId, id);
  }
}

export const departmentService = new DepartmentService();
