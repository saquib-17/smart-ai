import { Request, Response, NextFunction } from 'express';
import { teacherAssignmentService, TeacherAssignmentService } from './teacher-assignment.service';
import {
  CreateTeacherAssignmentDto,
  UpdateTeacherAssignmentDto,
  UpdateAssignmentStatusDto,
  TeacherAssignmentQueryDto,
} from './teacher-assignment.validation';

export class TeacherAssignmentController {
  constructor(private service: TeacherAssignmentService = teacherAssignmentService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: CreateTeacherAssignmentDto = req.body;
      const assignment = await this.service.createAssignment(institutionId, data);
      res.status(201).json({
        success: true,
        message: 'Teacher assigned successfully',
        data: assignment,
      });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as TeacherAssignmentQueryDto;
      const result = await this.service.listAssignments(institutionId, query);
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
      const assignment = await this.service.getAssignmentById(institutionId, id);
      res.status(200).json({
        success: true,
        data: assignment,
      });
    } catch (err) {
      next(err);
    }
  };

  getMyAssignments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const teacherMembershipId = req.context!.membershipId!;
      const assignments = await this.service.getAssignmentsByTeacher(institutionId, teacherMembershipId);
      const activeAssignments = assignments.filter((a) => a.status === 'ACTIVE');
      res.status(200).json({
        success: true,
        data: activeAssignments,
      });
    } catch (err) {
      next(err);
    }
  };

  getByTeacher = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const teacherId = req.params.teacherId as string;
      const assignments = await this.service.getAssignmentsByTeacher(institutionId, teacherId);
      res.status(200).json({
        success: true,
        data: assignments,
      });
    } catch (err) {
      next(err);
    }
  };

  getByOffering = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const subjectOfferingId = req.params.subjectOfferingId as string;
      const assignments = await this.service.getAssignmentsByOffering(institutionId, subjectOfferingId);
      res.status(200).json({
        success: true,
        data: assignments,
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateTeacherAssignmentDto = req.body;
      const assignment = await this.service.updateAssignment(institutionId, id, data);
      res.status(200).json({
        success: true,
        message: 'Teacher assignment updated successfully',
        data: assignment,
      });
    } catch (err) {
      next(err);
    }
  };

  updateStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateAssignmentStatusDto = req.body;
      const assignment = await this.service.updateAssignmentStatus(institutionId, id, data);
      res.status(200).json({
        success: true,
        message: 'Teacher assignment status updated successfully',
        data: assignment,
      });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      await this.service.deleteAssignment(institutionId, id);
      res.status(200).json({
        success: true,
        message: 'Teacher assignment deleted successfully',
      });
    } catch (err) {
      next(err);
    }
  };
}

export const teacherAssignmentController = new TeacherAssignmentController();
