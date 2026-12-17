import { Request, Response, NextFunction } from 'express';
import { programService, ProgramService } from './program.service';
import { CreateProgramDto, UpdateProgramDto, ProgramQueryDto } from './program.validation';

export class ProgramController {
  constructor(private service: ProgramService = programService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: CreateProgramDto = req.body;
      const program = await this.service.createProgram(institutionId, data);
      res.status(201).json({
        success: true,
        message: 'Program created successfully',
        data: program,
      });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as ProgramQueryDto;
      const result = await this.service.listPrograms(institutionId, query);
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
      const program = await this.service.getProgramById(institutionId, id);
      res.status(200).json({
        success: true,
        data: program,
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateProgramDto = req.body;
      const program = await this.service.updateProgram(institutionId, id, data);
      res.status(200).json({
        success: true,
        message: 'Program updated successfully',
        data: program,
      });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      await this.service.deleteProgram(institutionId, id);
      res.status(200).json({
        success: true,
        message: 'Program deleted successfully',
      });
    } catch (err) {
      next(err);
    }
  };
}

export const programController = new ProgramController();
