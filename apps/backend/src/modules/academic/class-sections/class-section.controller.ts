import { Request, Response, NextFunction } from 'express';
import { classSectionService, ClassSectionService } from './class-section.service';
import { CreateClassSectionDto, UpdateClassSectionDto, ClassSectionQueryDto } from './class-section.validation';

export class ClassSectionController {
  constructor(private service: ClassSectionService = classSectionService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: CreateClassSectionDto = req.body;
      const section = await this.service.createSection(institutionId, data);
      res.status(201).json({
        success: true,
        message: 'Class Section created successfully',
        data: section,
      });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as ClassSectionQueryDto;
      const result = await this.service.listSections(institutionId, query);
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
      const section = await this.service.getSectionById(institutionId, id);
      res.status(200).json({
        success: true,
        data: section,
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateClassSectionDto = req.body;
      const section = await this.service.updateSection(institutionId, id, data);
      res.status(200).json({
        success: true,
        message: 'Class Section updated successfully',
        data: section,
      });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      await this.service.deleteSection(institutionId, id);
      res.status(200).json({
        success: true,
        message: 'Class Section deleted successfully',
      });
    } catch (err) {
      next(err);
    }
  };
}

export const classSectionController = new ClassSectionController();
