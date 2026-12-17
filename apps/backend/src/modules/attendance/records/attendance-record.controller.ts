import { Request, Response, NextFunction } from 'express';
import { attendanceRecordService, AttendanceRecordService } from './attendance-record.service';
import {
  MarkAttendanceDto,
  MarkManualAttendanceDto,
  AttendanceRecordQueryDto,
} from './attendance-record.validation';

export class AttendanceRecordController {
  constructor(private service: AttendanceRecordService = attendanceRecordService) {}

  private getAuditContext(req: Request) {
    return {
      actorUserId: req.user?.sub || 'system',
      actorMembershipId: req.context?.membershipId,
      requestId: req.context?.requestId,
      ipAddress: req.context?.ipAddress,
      userAgent: req.context?.userAgent,
    };
  }

  mark = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: MarkAttendanceDto = req.body;
      const record = await this.service.markAttendance(
        institutionId,
        data,
        this.getAuditContext(req),
        {
          membershipId: req.context?.membershipId,
          roleCode: req.context?.roleCode,
          permissions: req.context?.permissions,
          isSuperAdmin: req.user?.isSuperAdmin || req.context?.isSuperAdmin,
        }
      );
      res.status(201).json({
        success: true,
        message: 'Attendance recorded successfully',
        data: record,
      });
    } catch (err) {
      next(err);
    }
  };

  markManual = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const data: MarkManualAttendanceDto = req.body;
      const result = await this.service.markManualAttendance(
        institutionId,
        data,
        this.getAuditContext(req)
      );
      res.status(result.isNew ? 201 : 200).json({
        success: true,
        message: result.isNew
          ? 'Manual attendance marked successfully'
          : 'Attendance record updated successfully',
        data: result.record,
      });
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as AttendanceRecordQueryDto;
      const result = await this.service.listRecords(institutionId, query);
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
      const record = await this.service.getRecordById(institutionId, id);
      res.status(200).json({
        success: true,
        data: record,
      });
    } catch (err) {
      next(err);
    }
  };

  getBySession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const sessionId = req.params.sessionId as string;
      const records = await this.service.getRecordsBySession(institutionId, sessionId);
      res.status(200).json({
        success: true,
        data: records,
      });
    } catch (err) {
      next(err);
    }
  };

  getStudentHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const studentId = req.params.studentId as string;
      const records = await this.service.getStudentHistory(institutionId, studentId);
      res.status(200).json({
        success: true,
        data: records,
      });
    } catch (err) {
      next(err);
    }
  };

  getByOffering = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const subjectOfferingId = req.params.subjectOfferingId as string;
      const records = await this.service.getRecordsByOffering(institutionId, subjectOfferingId);
      res.status(200).json({
        success: true,
        data: records,
      });
    } catch (err) {
      next(err);
    }
  };

  getBySection = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const classSectionId = req.params.classSectionId as string;
      const records = await this.service.getClassWiseAttendance(institutionId, classSectionId);
      res.status(200).json({
        success: true,
        data: records,
      });
    } catch (err) {
      next(err);
    }
  };
}

export const attendanceRecordController = new AttendanceRecordController();
