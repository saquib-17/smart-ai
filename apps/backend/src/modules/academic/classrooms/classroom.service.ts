import { classroomRepository, ClassroomRepository } from './classroom.repository';
import { CreateClassroomDto, UpdateClassroomDto, ClassroomQueryDto } from './classroom.validation';
import { AppError } from '../../../middleware/error-handler';

export class ClassroomService {
  constructor(private repo: ClassroomRepository = classroomRepository) {}

  async createClassroom(institutionId: string, data: CreateClassroomDto) {
    const existing = await this.repo.findByCode(institutionId, data.code);
    if (existing) {
      throw AppError.conflict(`Classroom with code "${data.code}" already exists in this institution`, 'DUPLICATE_CLASSROOM_CODE');
    }

    if (data.latitude < -90 || data.latitude > 90) {
      throw AppError.badRequest('Latitude must be between -90 and 90', 'INVALID_LATITUDE');
    }
    if (data.longitude < -180 || data.longitude > 180) {
      throw AppError.badRequest('Longitude must be between -180 and 180', 'INVALID_LONGITUDE');
    }

    return this.repo.create(institutionId, data);
  }

  async getClassroomById(institutionId: string, id: string) {
    const classroom = await this.repo.findById(institutionId, id);
    if (!classroom) {
      throw AppError.notFound('Classroom not found', 'CLASSROOM_NOT_FOUND');
    }
    return classroom;
  }

  async listClassrooms(institutionId: string, query: ClassroomQueryDto) {
    return this.repo.findAll(institutionId, query);
  }

  async updateClassroom(institutionId: string, id: string, data: UpdateClassroomDto) {
    await this.getClassroomById(institutionId, id);

    if (data.code) {
      const existing = await this.repo.findByCode(institutionId, data.code);
      if (existing && existing.id !== id) {
        throw AppError.conflict(`Classroom with code "${data.code}" already exists in this institution`, 'DUPLICATE_CLASSROOM_CODE');
      }
    }

    if (data.latitude !== undefined && (data.latitude < -90 || data.latitude > 90)) {
      throw AppError.badRequest('Latitude must be between -90 and 90', 'INVALID_LATITUDE');
    }
    if (data.longitude !== undefined && (data.longitude < -180 || data.longitude > 180)) {
      throw AppError.badRequest('Longitude must be between -180 and 180', 'INVALID_LONGITUDE');
    }

    return this.repo.update(institutionId, id, data);
  }

  async deleteClassroom(institutionId: string, id: string) {
    await this.getClassroomById(institutionId, id);

    const dependents = await this.repo.countDependents(institutionId, id);
    if (dependents.attendanceSessions > 0) {
      throw AppError.conflict(
        `Cannot delete classroom because it is referenced by ${dependents.attendanceSessions} active or historical attendance session(s). Archive it instead by setting isActive to false.`,
        'CLASSROOM_HAS_DEPENDENTS'
      );
    }

    return this.repo.delete(institutionId, id);
  }
}

export const classroomService = new ClassroomService();
