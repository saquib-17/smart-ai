import { Request, Response, NextFunction } from 'express';
import {
  attendanceAnalyticsService,
  AttendanceAnalyticsService,
} from './attendance-analytics.service';
import { DateRangeAnalyticsQueryDto } from './attendance-analytics.validation';

export class AttendanceAnalyticsController {
  constructor(private service: AttendanceAnalyticsService = attendanceAnalyticsService) {}

  getStudentOverall = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const studentId = req.params.studentId as string;
      const summary = await this.service.getStudentOverallAttendance(institutionId, studentId);
      res.status(200).json({
        success: true,
        data: summary,
      });
    } catch (err) {
      next(err);
    }
  };

  getStudentSubjects = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const studentId = req.params.studentId as string;
      const data = await this.service.getStudentSubjectAttendance(institutionId, studentId);
      res.status(200).json({
        success: true,
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getClassSummary = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const classSectionId = req.params.classSectionId as string;
      const summary = await this.service.getClassSectionSummary(institutionId, classSectionId);
      res.status(200).json({
        success: true,
        data: summary,
      });
    } catch (err) {
      next(err);
    }
  };

  getOfferingSummary = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const subjectOfferingId = req.params.subjectOfferingId as string;
      const summary = await this.service.getSubjectOfferingSummary(
        institutionId,
        subjectOfferingId
      );
      res.status(200).json({
        success: true,
        data: summary,
      });
    } catch (err) {
      next(err);
    }
  };

  getDateRangeReport = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const institutionId = req.context!.institutionId!;
      const query = req.query as unknown as DateRangeAnalyticsQueryDto;
      const report = await this.service.getDateRangeReport(institutionId, query);
      res.status(200).json({
        success: true,
        data: report,
      });
    } catch (err) {
      next(err);
    }
  };
}

export const attendanceAnalyticsController = new AttendanceAnalyticsController();
