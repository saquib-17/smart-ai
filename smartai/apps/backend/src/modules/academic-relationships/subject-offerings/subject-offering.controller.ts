import { Request, Response, NextFunction } from 'express';
import { subjectOfferingService, SubjectOfferingService } from './subject-offering.service';
import {
  CreateSubjectOfferingDto,
  UpdateSubjectOfferingDto,
  UpdateOfferingStatusDto,
  SubjectOfferingQueryDto,
} from './subject-offering.validation';

export class SubjectOfferingController {
  constructor(private service: SubjectOfferingService = subjectOfferingService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: CreateSubjectOfferingDto = req.body;
      const offering = await this.service.createOffering(institutionId, data);
      res.status(201).json({
        success: true,
        message: 'Subject offering created successfully',
        data: offering,
      });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as SubjectOfferingQueryDto;
      const result = await this.service.listOfferings(institutionId, query);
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
      const offering = await this.service.getOfferingById(institutionId, id);
      res.status(200).json({
        success: true,
        data: offering,
      });
    } catch (err) {
      next(err);
    }
  };

  getBySection = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const classSectionId = req.params.classSectionId as string;
      const offerings = await this.service.getOfferingsBySection(institutionId, classSectionId);
      res.status(200).json({
        success: true,
        data: offerings,
      });
    } catch (err) {
      next(err);
    }
  };

  getBySubject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const subjectId = req.params.subjectId as string;
      const offerings = await this.service.getOfferingsBySubject(institutionId, subjectId);
      res.status(200).json({
        success: true,
        data: offerings,
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateSubjectOfferingDto = req.body;
      const offering = await this.service.updateOffering(institutionId, id, data);
      res.status(200).json({
        success: true,
        message: 'Subject offering updated successfully',
        data: offering,
      });
    } catch (err) {
      next(err);
    }
  };

  updateStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateOfferingStatusDto = req.body;
      const offering = await this.service.updateOfferingStatus(institutionId, id, data.status);
      res.status(200).json({
        success: true,
        message: 'Subject offering status updated successfully',
        data: offering,
      });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      await this.service.deleteOffering(institutionId, id);
      res.status(200).json({
        success: true,
        message: 'Subject offering deleted successfully',
      });
    } catch (err) {
      next(err);
    }
  };
}

export const subjectOfferingController = new SubjectOfferingController();
