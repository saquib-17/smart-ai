import { Request, Response, NextFunction } from 'express';
import { academicYearService, AcademicYearService } from './academic-year.service';
import { CreateAcademicYearDto, UpdateAcademicYearDto, AcademicYearQueryDto } from './academic-year.validation';

export class AcademicYearController {
  constructor(private service: AcademicYearService = academicYearService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: CreateAcademicYearDto = req.body;
      const academicYear = await this.service.createAcademicYear(institutionId, data);
      res.status(201).json({
        success: true,
        message: 'Academic Year created successfully',
        data: academicYear,
      });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as AcademicYearQueryDto;
      const result = await this.service.listAcademicYears(institutionId, query);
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
      const academicYear = await this.service.getAcademicYearById(institutionId, id);
      res.status(200).json({
        success: true,
        data: academicYear,
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateAcademicYearDto = req.body;
      const academicYear = await this.service.updateAcademicYear(institutionId, id, data);
      res.status(200).json({
        success: true,
        message: 'Academic Year updated successfully',
        data: academicYear,
      });
    } catch (err) {
      next(err);
    }
  };

  setCurrent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const academicYear = await this.service.setCurrentAcademicYear(institutionId, id);
      res.status(200).json({
        success: true,
        message: 'Academic Year set as current successfully',
        data: academicYear,
      });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      await this.service.deleteAcademicYear(institutionId, id);
      res.status(200).json({
        success: true,
        message: 'Academic Year deleted successfully',
      });
    } catch (err) {
      next(err);
    }
  };
}

export const academicYearController = new AcademicYearController();
