import {
  attendanceAnalyticsRepository,
  AttendanceAnalyticsRepository,
} from './attendance-analytics.repository';
import { DateRangeAnalyticsQueryDto } from './attendance-analytics.validation';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../middleware/error-handler';

export class AttendanceAnalyticsService {
  constructor(private repo: AttendanceAnalyticsRepository = attendanceAnalyticsRepository) {}

  async getStudentOverallAttendance(institutionId: string, studentMembershipId: string) {
    const membership = await prisma.institutionMembership.findFirst({
      where: { id: studentMembershipId, institutionId },
    });
    if (!membership) {
      throw AppError.notFound('Student membership not found in this institution', 'MEMBERSHIP_NOT_FOUND');
    }

    const summary = await this.repo.getStudentOverall(institutionId, studentMembershipId);
    if (!summary) {
      throw AppError.notFound('Student attendance summary could not be found', 'STUDENT_NOT_FOUND');
    }
    return summary;
  }

  async getStudentSubjectAttendance(institutionId: string, studentMembershipId: string) {
    const membership = await prisma.institutionMembership.findFirst({
      where: { id: studentMembershipId, institutionId },
    });
    if (!membership) {
      throw AppError.notFound('Student membership not found in this institution', 'MEMBERSHIP_NOT_FOUND');
    }

    return this.repo.getStudentSubjectBreakdown(institutionId, studentMembershipId);
  }

  async getClassSectionSummary(institutionId: string, classSectionId: string) {
    const section = await prisma.classSection.findFirst({
      where: { id: classSectionId, institutionId },
    });
    if (!section) {
      throw AppError.notFound('Class section not found in this institution', 'SECTION_NOT_FOUND');
    }

    const summary = await this.repo.getClassSectionSummary(institutionId, classSectionId);
    return summary;
  }

  async getSubjectOfferingSummary(institutionId: string, subjectOfferingId: string) {
    const offering = await prisma.subjectOffering.findFirst({
      where: { id: subjectOfferingId, institutionId },
    });
    if (!offering) {
      throw AppError.notFound('Subject offering not found in this institution', 'OFFERING_NOT_FOUND');
    }

    const summary = await this.repo.getSubjectOfferingSummary(institutionId, subjectOfferingId);
    return summary;
  }

  async getDateRangeReport(institutionId: string, query: DateRangeAnalyticsQueryDto) {
    const start = new Date(query.startDate);
    const end = new Date(query.endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw AppError.badRequest('Invalid start or end date format', 'INVALID_DATE_FORMAT');
    }
    if (end < start) {
      throw AppError.badRequest('End date must be greater than or equal to start date', 'INVALID_DATE_RANGE');
    }

    return this.repo.getDateRangeReport(institutionId, query);
  }
}

export const attendanceAnalyticsService = new AttendanceAnalyticsService();
