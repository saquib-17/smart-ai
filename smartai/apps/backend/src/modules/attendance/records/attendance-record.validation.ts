import { z } from 'zod';
import {
  AttendanceStatus,
  AttendanceMethod,
  AttendanceVerificationStatus,
} from '@prisma/client';

export const markAttendanceSchema = z.object({
  attendanceSessionId: z.string().uuid('Attendance session ID must be a valid UUID'),
  studentEnrollmentId: z.string().uuid('Student enrollment ID must be a valid UUID'),
  status: z.nativeEnum(AttendanceStatus).optional().default(AttendanceStatus.PRESENT),
  attendanceMethod: z.nativeEnum(AttendanceMethod).optional().default(AttendanceMethod.FACE_GPS),
  checkInAt: z.coerce.date().optional(),
  qrNonce: z.string().min(16).max(128).optional(),
  coordinates: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .optional(),
  faceImageBase64: z.string().min(50, 'Invalid face image payload').optional(),
});

export const markManualAttendanceSchema = z.object({
  attendanceSessionId: z.string().uuid('Attendance session ID must be a valid UUID'),
  studentEnrollmentId: z.string().uuid('Student enrollment ID must be a valid UUID'),
  status: z.nativeEnum(AttendanceStatus, {
    errorMap: () => ({ message: 'Valid attendance status is required' }),
  }),
  reason: z.string().trim().max(500).optional().nullable(),
  checkInAt: z.coerce.date().optional(),
});

export const attendanceRecordQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  attendanceSessionId: z.string().uuid().optional(),
  studentEnrollmentId: z.string().uuid().optional(),
  studentMembershipId: z.string().uuid().optional(),
  subjectOfferingId: z.string().uuid().optional(),
  classSectionId: z.string().uuid().optional(),
  status: z.nativeEnum(AttendanceStatus).optional(),
  attendanceMethod: z.nativeEnum(AttendanceMethod).optional(),
  verificationStatus: z.nativeEnum(AttendanceVerificationStatus).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export type MarkAttendanceDto = z.infer<typeof markAttendanceSchema>;
export type MarkManualAttendanceDto = z.infer<typeof markManualAttendanceSchema>;
export type AttendanceRecordQueryDto = z.infer<typeof attendanceRecordQuerySchema>;
