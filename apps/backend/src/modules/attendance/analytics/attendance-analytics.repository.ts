import { prisma } from '../../../lib/prisma';
import { SessionStatus, AttendanceStatus, EnrollmentStatus } from '@prisma/client';
import {
  StudentAttendanceSummary,
  StudentSubjectAttendance,
  ClassAttendanceSummary,
  SubjectAttendanceSummary,
  DateRangeAttendanceItem,
} from '../attendance.types';
import { DateRangeAnalyticsQueryDto } from './attendance-analytics.validation';

export class AttendanceAnalyticsRepository {
  async getStudentOverall(
    institutionId: string,
    studentMembershipId: string
  ): Promise<StudentAttendanceSummary | null> {
    const student = await prisma.institutionMembership.findFirst({
      where: {
        id: studentMembershipId,
        institutionId,
      },
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
        studentEnrollments: {
          where: { status: EnrollmentStatus.ACTIVE },
          select: { id: true, classSectionId: true },
        },
      },
    });

    if (!student) return null;

    const studentName = `${student.user.firstName} ${student.user.lastName}`.trim();
    const sectionIds = student.studentEnrollments.map((e) => e.classSectionId);

    // Find all completed or active sessions for offerings in the student's enrolled sections
    const totalSessions = await prisma.attendanceSession.count({
      where: {
        institutionId,
        subjectOffering: {
          classSectionId: { in: sectionIds },
        },
        status: { in: [SessionStatus.COMPLETED, SessionStatus.ACTIVE] },
      },
    });

    // Aggregate attendance records for this student
    const records = await prisma.attendanceRecord.findMany({
      where: {
        institutionId,
        studentEnrollment: {
          studentMembershipId,
        },
      },
      select: {
        status: true,
      },
    });

    let presentCount = 0;
    let lateCount = 0;
    let absentCount = 0;
    let excusedCount = 0;

    for (const rec of records) {
      if (rec.status === AttendanceStatus.PRESENT) presentCount++;
      else if (rec.status === AttendanceStatus.LATE) lateCount++;
      else if (rec.status === AttendanceStatus.ABSENT) absentCount++;
      else if (rec.status === AttendanceStatus.EXCUSED) excusedCount++;
    }

    const attendedSessions = presentCount + lateCount;
    // Calculate percentage against total sessions, or against records if totalSessions is 0
    const denominator = totalSessions > 0 ? totalSessions : records.length;
    const overallPercentage =
      denominator > 0 ? Math.round((attendedSessions / denominator) * 10000) / 100 : 0.0;

    return {
      studentMembershipId,
      studentName,
      memberNumber: student.memberNumber ?? '',
      totalSessions: denominator,
      attendedSessions,
      presentCount,
      lateCount,
      absentCount,
      excusedCount,
      overallPercentage,
    };
  }

  async getStudentSubjectBreakdown(
    institutionId: string,
    studentMembershipId: string
  ): Promise<StudentSubjectAttendance[]> {
    // 1. Get active enrollments of student
    const enrollments = await prisma.studentEnrollment.findMany({
      where: {
        institutionId,
        studentMembershipId,
        status: EnrollmentStatus.ACTIVE,
      },
      select: {
        id: true,
        classSectionId: true,
      },
    });

    const sectionIds = enrollments.map((e) => e.classSectionId);

    // 2. Get all subject offerings in those sections
    const offerings = await prisma.subjectOffering.findMany({
      where: {
        institutionId,
        classSectionId: { in: sectionIds },
      },
      include: {
        subject: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    });

    const results: StudentSubjectAttendance[] = [];

    for (const offering of offerings) {
      const totalSessions = await prisma.attendanceSession.count({
        where: {
          institutionId,
          subjectOfferingId: offering.id,
          status: { in: [SessionStatus.COMPLETED, SessionStatus.ACTIVE] },
        },
      });

      const records = await prisma.attendanceRecord.findMany({
        where: {
          institutionId,
          studentEnrollment: {
            studentMembershipId,
          },
          attendanceSession: {
            subjectOfferingId: offering.id,
          },
        },
        select: {
          status: true,
        },
      });

      let presentCount = 0;
      let lateCount = 0;
      for (const rec of records) {
        if (rec.status === AttendanceStatus.PRESENT) presentCount++;
        else if (rec.status === AttendanceStatus.LATE) lateCount++;
      }

      const attendedSessions = presentCount + lateCount;
      const denominator = totalSessions > 0 ? totalSessions : records.length;
      const percentage =
        denominator > 0 ? Math.round((attendedSessions / denominator) * 10000) / 100 : 0.0;

      results.push({
        subjectId: offering.subject.id,
        subjectName: offering.subject.name,
        subjectCode: offering.subject.code,
        subjectOfferingId: offering.id,
        totalSessions: denominator,
        attendedSessions,
        percentage,
      });
    }

    return results;
  }

  async getClassSectionSummary(
    institutionId: string,
    classSectionId: string
  ): Promise<ClassAttendanceSummary | null> {
    const section = await prisma.classSection.findFirst({
      where: { id: classSectionId, institutionId },
    });

    if (!section) return null;

    const totalStudents = await prisma.studentEnrollment.count({
      where: {
        institutionId,
        classSectionId,
        status: EnrollmentStatus.ACTIVE,
      },
    });

    const totalSessions = await prisma.attendanceSession.count({
      where: {
        institutionId,
        subjectOffering: { classSectionId },
        status: { in: [SessionStatus.COMPLETED, SessionStatus.ACTIVE] },
      },
    });

    const records = await prisma.attendanceRecord.findMany({
      where: {
        institutionId,
        studentEnrollment: { classSectionId },
      },
      select: { status: true },
    });

    let presentCount = 0;
    let lateCount = 0;
    let absentCount = 0;
    let excusedCount = 0;

    for (const rec of records) {
      if (rec.status === AttendanceStatus.PRESENT) presentCount++;
      else if (rec.status === AttendanceStatus.LATE) lateCount++;
      else if (rec.status === AttendanceStatus.ABSENT) absentCount++;
      else if (rec.status === AttendanceStatus.EXCUSED) excusedCount++;
    }

    const totalRecords = records.length;
    const attended = presentCount + lateCount;
    const overallPercentage =
      totalRecords > 0 ? Math.round((attended / totalRecords) * 10000) / 100 : 0.0;

    return {
      classSectionId,
      classSectionName: section.name,
      totalStudents,
      totalSessions,
      totalRecords,
      presentCount,
      lateCount,
      absentCount,
      excusedCount,
      overallPercentage,
    };
  }

  async getSubjectOfferingSummary(
    institutionId: string,
    subjectOfferingId: string
  ): Promise<SubjectAttendanceSummary | null> {
    const offering = await prisma.subjectOffering.findFirst({
      where: { id: subjectOfferingId, institutionId },
      include: {
        subject: true,
        classSection: true,
      },
    });

    if (!offering) return null;

    const totalStudentsEnrolled = await prisma.studentEnrollment.count({
      where: {
        institutionId,
        classSectionId: offering.classSectionId,
        status: EnrollmentStatus.ACTIVE,
      },
    });

    const totalSessions = await prisma.attendanceSession.count({
      where: {
        institutionId,
        subjectOfferingId,
        status: { in: [SessionStatus.COMPLETED, SessionStatus.ACTIVE] },
      },
    });

    const records = await prisma.attendanceRecord.findMany({
      where: {
        institutionId,
        attendanceSession: { subjectOfferingId },
      },
      select: { status: true },
    });

    let presentCount = 0;
    let lateCount = 0;

    for (const rec of records) {
      if (rec.status === AttendanceStatus.PRESENT) presentCount++;
      else if (rec.status === AttendanceStatus.LATE) lateCount++;
    }

    const totalAttendanceRecords = records.length;
    const attended = presentCount + lateCount;
    const averageAttendancePercentage =
      totalAttendanceRecords > 0
        ? Math.round((attended / totalAttendanceRecords) * 10000) / 100
        : 0.0;

    return {
      subjectOfferingId,
      subjectId: offering.subject.id,
      subjectName: offering.subject.name,
      subjectCode: offering.subject.code,
      classSectionId: offering.classSection.id,
      classSectionName: offering.classSection.name,
      totalSessions,
      totalStudentsEnrolled,
      totalAttendanceRecords,
      averageAttendancePercentage,
    };
  }

  async getDateRangeReport(
    institutionId: string,
    query: DateRangeAnalyticsQueryDto
  ): Promise<DateRangeAttendanceItem[]> {
    const start = new Date(query.startDate);
    const end = new Date(query.endDate);
    end.setHours(23, 59, 59, 999);

    const sessionWhere: any = {
      institutionId,
      sessionDate: {
        gte: start,
        lte: end,
      },
    };

    if (query.subjectOfferingId) {
      sessionWhere.subjectOfferingId = query.subjectOfferingId;
    }

    if (query.classSectionId) {
      sessionWhere.subjectOffering = {
        classSectionId: query.classSectionId,
      };
    }

    const sessions = await prisma.attendanceSession.findMany({
      where: sessionWhere,
      select: {
        id: true,
        sessionDate: true,
      },
    });

    const sessionIds = sessions.map((s) => s.id);

    // Group sessions by date string (YYYY-MM-DD)
    const dateMap = new Map<
      string,
      {
        sessionIds: string[];
        records: { status: AttendanceStatus }[];
      }
    >();

    for (const session of sessions) {
      const parts = session.sessionDate.toISOString().split('T');
      const dateStr = parts[0] || '';
      if (!dateMap.has(dateStr)) {
        dateMap.set(dateStr, { sessionIds: [], records: [] });
      }
      dateMap.get(dateStr)!.sessionIds.push(session.id);
    }

    if (sessionIds.length > 0) {
      const records = await prisma.attendanceRecord.findMany({
        where: {
          institutionId,
          attendanceSessionId: { in: sessionIds },
        },
        select: {
          attendanceSessionId: true,
          status: true,
        },
      });

      // Map session ID to date string
      const sessionDateMap = new Map<string, string>();
      for (const session of sessions) {
        const parts = session.sessionDate.toISOString().split('T');
        sessionDateMap.set(session.id, parts[0] || '');
      }

      for (const rec of records) {
        const dateStr = sessionDateMap.get(rec.attendanceSessionId);
        if (dateStr && dateMap.has(dateStr)) {
          dateMap.get(dateStr)!.records.push({ status: rec.status });
        }
      }
    }

    const items: DateRangeAttendanceItem[] = [];

    // Sort dates ascending
    const sortedDates = Array.from(dateMap.keys()).sort();

    for (const date of sortedDates) {
      const data = dateMap.get(date)!;
      let presentCount = 0;
      let lateCount = 0;
      let absentCount = 0;

      for (const r of data.records) {
        if (r.status === AttendanceStatus.PRESENT) presentCount++;
        else if (r.status === AttendanceStatus.LATE) lateCount++;
        else if (r.status === AttendanceStatus.ABSENT) absentCount++;
      }

      const totalRecords = data.records.length;
      const attended = presentCount + lateCount;
      const attendancePercentage =
        totalRecords > 0 ? Math.round((attended / totalRecords) * 10000) / 100 : 0.0;

      items.push({
        date,
        totalSessions: data.sessionIds.length,
        totalRecords,
        presentCount,
        absentCount,
        lateCount,
        attendancePercentage,
      });
    }

    return items;
  }
}

export const attendanceAnalyticsRepository = new AttendanceAnalyticsRepository();
