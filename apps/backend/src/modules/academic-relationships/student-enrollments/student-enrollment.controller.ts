import { Request, Response, NextFunction } from 'express';
import { EnrollmentStatus } from '@prisma/client';
import { z } from 'zod';
import { studentEnrollmentService, StudentEnrollmentService } from './student-enrollment.service';
import { AppError } from '../../../middleware/error-handler';
import {
  CreateStudentEnrollmentDto,
  UpdateStudentEnrollmentDto,
  UpdateEnrollmentStatusDto,
  StudentEnrollmentQueryDto,
} from './student-enrollment.validation';

export class StudentEnrollmentController {
  constructor(private service: StudentEnrollmentService = studentEnrollmentService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: CreateStudentEnrollmentDto = req.body;
      const enrollment = await this.service.createEnrollment(institutionId, data);
      res.status(201).json({
        success: true,
        message: 'Student enrollment created successfully',
        data: enrollment,
      });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as StudentEnrollmentQueryDto;
      const result = await this.service.listEnrollments(institutionId, query);
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (err) {
      next(err);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const enrollment = await this.service.getEnrollmentById(institutionId, id);
      res.status(200).json({
        success: true,
        data: enrollment,
      });
    } catch (err) {
      next(err);
    }
  };

  getMyEnrollments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const studentMembershipId = req.context!.membershipId!;
      const enrollments = await this.service.getStudentHistory(institutionId, studentMembershipId);
      const activeEnrollments = enrollments.filter((e) => e.status === EnrollmentStatus.ACTIVE);
      res.status(200).json({
        success: true,
        data: activeEnrollments,
      });
    } catch (err) {
      next(err);
    }
  };

  getBySection = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const parsedId = z.string().uuid('Invalid class section ID').safeParse(req.params.classSectionId);
      if (!parsedId.success) {
        throw AppError.badRequest('Invalid class section ID', 'INVALID_CLASS_SECTION_ID');
      }
      const result = await this.service.listEnrollments(institutionId, {
        classSectionId: parsedId.data,
        status: EnrollmentStatus.ACTIVE,
        page: 1,
        limit: 100,
      });
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (err) {
      next(err);
    }
  };

  getStudentHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const studentId = req.params.studentId as string;
      const enrollments = await this.service.getStudentHistory(institutionId, studentId);
      res.status(200).json({
        success: true,
        data: enrollments,
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateStudentEnrollmentDto = req.body;
      const enrollment = await this.service.updateEnrollment(institutionId, id, data);
      res.status(200).json({
        success: true,
        message: 'Student enrollment updated successfully',
        data: enrollment,
      });
    } catch (err) {
      next(err);
    }
  };

  updateStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateEnrollmentStatusDto = req.body;
      const enrollment = await this.service.updateEnrollmentStatus(institutionId, id, data);
      res.status(200).json({
        success: true,
        message: 'Student enrollment status updated successfully',
        data: enrollment,
      });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      await this.service.deleteEnrollment(institutionId, id);
      res.status(200).json({
        success: true,
        message: 'Student enrollment deleted successfully',
      });
    } catch (err) {
      next(err);
    }
  };
}

export const studentEnrollmentController = new StudentEnrollmentController();
