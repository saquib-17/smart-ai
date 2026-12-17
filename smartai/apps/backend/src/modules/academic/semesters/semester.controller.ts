import { Request, Response, NextFunction } from 'express';
import { semesterService, SemesterService } from './semester.service';
import { CreateSemesterDto, UpdateSemesterDto, SemesterQueryDto } from './semester.validation';

export class SemesterController {
  constructor(private service: SemesterService = semesterService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: CreateSemesterDto = req.body;
      const semester = await this.service.createSemester(institutionId, data);
      res.status(201).json({
        success: true,
        message: 'Semester created successfully',
        data: semester,
      });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as SemesterQueryDto;
      const result = await this.service.listSemesters(institutionId, query);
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
      const semester = await this.service.getSemesterById(institutionId, id);
      res.status(200).json({
        success: true,
        data: semester,
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateSemesterDto = req.body;
      const semester = await this.service.updateSemester(institutionId, id, data);
      res.status(200).json({
        success: true,
        message: 'Semester updated successfully',
        data: semester,
      });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      await this.service.deleteSemester(institutionId, id);
      res.status(200).json({
        success: true,
        message: 'Semester deleted successfully',
      });
    } catch (err) {
      next(err);
    }
  };
}

export const semesterController = new SemesterController();
