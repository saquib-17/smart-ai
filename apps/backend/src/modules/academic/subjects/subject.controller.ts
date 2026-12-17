import { Request, Response, NextFunction } from 'express';
import { subjectService, SubjectService } from './subject.service';
import { CreateSubjectDto, UpdateSubjectDto, SubjectQueryDto } from './subject.validation';

export class SubjectController {
  constructor(private service: SubjectService = subjectService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: CreateSubjectDto = req.body;
      const subject = await this.service.createSubject(institutionId, data);
      res.status(201).json({
        success: true,
        message: 'Subject created successfully',
        data: subject,
      });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as SubjectQueryDto;
      const result = await this.service.listSubjects(institutionId, query);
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
      const subject = await this.service.getSubjectById(institutionId, id);
      res.status(200).json({
        success: true,
        data: subject,
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateSubjectDto = req.body;
      const subject = await this.service.updateSubject(institutionId, id, data);
      res.status(200).json({
        success: true,
        message: 'Subject updated successfully',
        data: subject,
      });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      await this.service.deleteSubject(institutionId, id);
      res.status(200).json({
        success: true,
        message: 'Subject deleted successfully',
      });
    } catch (err) {
      next(err);
    }
  };
}

export const subjectController = new SubjectController();
