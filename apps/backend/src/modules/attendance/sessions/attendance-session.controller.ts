import { Request, Response, NextFunction } from 'express';
import { attendanceSessionService, AttendanceSessionService } from './attendance-session.service';
import {
  CreateAttendanceSessionDto,
  UpdateAttendanceSessionDto,
  AttendanceSessionQueryDto,
} from './attendance-session.validation';

export class AttendanceSessionController {
  constructor(private service: AttendanceSessionService = attendanceSessionService) {}

  private getAuditContext(req: Request) {
    return {
      actorUserId: req.user?.sub || 'system',
      actorMembershipId: req.context?.membershipId,
      requestId: req.context?.requestId,
      ipAddress: req.context?.ipAddress,
      userAgent: req.context?.userAgent,
    };
  }

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: CreateAttendanceSessionDto = req.body;
      const session = await this.service.createSession(
        institutionId,
        data,
        this.getAuditContext(req)
      );
      res.status(201).json({
        success: true,
        message: 'Attendance session created successfully',
        data: session,
      });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as AttendanceSessionQueryDto;
      const result = await this.service.listSessions(institutionId, query);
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
      const session = await this.service.getSessionById(institutionId, id);
      res.status(200).json({
        success: true,
        data: session,
      });
    } catch (err) {
      next(err);
    }
  };

  getBySubjectOffering = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const subjectOfferingId = req.params.subjectOfferingId as string;
      const sessions = await this.service.getSessionsBySubjectOffering(
        institutionId,
        subjectOfferingId
      );
      res.status(200).json({
        success: true,
        data: sessions,
      });
    } catch (err) {
      next(err);
    }
  };

  getByTeacher = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const teacherId = req.params.teacherId as string;
      const sessions = await this.service.getSessionsByTeacher(institutionId, teacherId);
      res.status(200).json({
        success: true,
        data: sessions,
      });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const data: UpdateAttendanceSessionDto = req.body;
      const session = await this.service.updateSession(
        institutionId,
        id,
        data,
        this.getAuditContext(req)
      );
      res.status(200).json({
        success: true,
        message: 'Attendance session updated successfully',
        data: session,
      });
    } catch (err) {
      next(err);
    }
  };

  start = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const session = await this.service.startSession(
        institutionId,
        id,
        this.getAuditContext(req)
      );
      res.status(200).json({
        success: true,
        message: 'Attendance session started successfully',
        data: session,
      });
    } catch (err) {
      next(err);
    }
  };

  close = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const session = await this.service.closeSession(
        institutionId,
        id,
        this.getAuditContext(req)
      );
      res.status(200).json({
        success: true,
        message: 'Attendance session completed successfully',
        data: session,
      });
    } catch (err) {
      next(err);
    }
  };

  cancel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      const session = await this.service.cancelSession(
        institutionId,
        id,
        this.getAuditContext(req)
      );
      res.status(200).json({
        success: true,
        message: 'Attendance session cancelled successfully',
        data: session,
      });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const id = req.params.id as string;
      await this.service.deleteSession(institutionId, id);
      res.status(200).json({
        success: true,
        message: 'Attendance session deleted successfully',
      });
    } catch (err) {
      next(err);
    }
  };
}

export const attendanceSessionController = new AttendanceSessionController();
