import { Request, Response, NextFunction } from 'express';
import { classroomService, ClassroomService } from './classroom.service';
import { CreateClassroomDto, UpdateClassroomDto, ClassroomQueryDto } from './classroom.validation';

export class ClassroomController {
  constructor(private service: ClassroomService = classroomService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: CreateClassroomDto = req.body;
      const classroom = await this.service.createClassroom(institutionId, data);
      res.status(201).json({
        success: true,
        message: 'Classroom created successfully',
        data: classroom,
      });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as ClassroomQueryDto;
      const result = await this.service.listClassrooms(institutionId, query);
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
      const classroom = await this.service.getClassroomById(institutionId, id);
      res.status(200).json({
        success: true,
        data: classroom,
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateClassroomDto = req.body;
      const classroom = await this.service.updateClassroom(institutionId, id, data);
      res.status(200).json({
        success: true,
        message: 'Classroom updated successfully',
        data: classroom,
      });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      await this.service.deleteClassroom(institutionId, id);
      res.status(200).json({
        success: true,
        message: 'Classroom deleted successfully',
      });
    } catch (err) {
      next(err);
    }
  };
}

export const classroomController = new ClassroomController();
