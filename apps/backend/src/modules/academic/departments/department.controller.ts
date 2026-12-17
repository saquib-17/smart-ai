import { Request, Response, NextFunction } from 'express';
import { departmentService, DepartmentService } from './department.service';
import { CreateDepartmentDto, UpdateDepartmentDto, DepartmentQueryDto } from './department.validation';

export class DepartmentController {
  constructor(private service: DepartmentService = departmentService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: CreateDepartmentDto = req.body;
      const department = await this.service.createDepartment(institutionId, data);
      res.status(201).json({
        success: true,
        message: 'Department created successfully',
        data: department,
      });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as DepartmentQueryDto;
      const result = await this.service.listDepartments(institutionId, query);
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
      const department = await this.service.getDepartmentById(institutionId, id);
      res.status(200).json({
        success: true,
        data: department,
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateDepartmentDto = req.body;
      const department = await this.service.updateDepartment(institutionId, id, data);
      res.status(200).json({
        success: true,
        message: 'Department updated successfully',
        data: department,
      });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      await this.service.deleteDepartment(institutionId, id);
      res.status(200).json({
        success: true,
        message: 'Department deleted successfully',
      });
    } catch (err) {
      next(err);
    }
  };
}

export const departmentController = new DepartmentController();
