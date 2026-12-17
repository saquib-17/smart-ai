import { z } from 'zod';
import { SessionStatus, AttendanceMethod } from '@prisma/client';

export const createAttendanceSessionSchema = z
  .object({
    subjectOfferingId: z.string().uuid('Subject Offering ID must be a valid UUID'),
    teacherAssignmentId: z.string().uuid('Teacher Assignment ID must be a valid UUID'),
    classroomId: z.string().uuid('Classroom ID must be a valid UUID').optional().nullable(),
    title: z.string().trim().min(1, 'Title is required').max(255),
    description: z.string().trim().max(1000).optional().nullable(),
    sessionDate: z.coerce.date({ invalid_type_error: 'Invalid session date' }),
    scheduledStart: z.coerce.date({ invalid_type_error: 'Invalid scheduled start time' }),
    scheduledEnd: z.coerce.date({ invalid_type_error: 'Invalid scheduled end time' }),
    status: z.nativeEnum(SessionStatus).optional().default(SessionStatus.SCHEDULED),
    allowedAttendanceMethods: z
      .array(z.nativeEnum(AttendanceMethod))
      .optional()
      .default([AttendanceMethod.FACE_GPS, AttendanceMethod.DYNAMIC_QR, AttendanceMethod.MANUAL]),
    geofenceLatitude: z
      .number()
      .min(-90.0, 'Latitude must be between -90 and 90')
      .max(90.0, 'Latitude must be between -90 and 90')
      .optional(),
    geofenceLongitude: z
      .number()
      .min(-180.0, 'Longitude must be between -180 and 180')
      .max(180.0, 'Longitude must be between -180 and 180')
      .optional(),
    geofenceRadius: z.number().positive('Geofence radius must be positive').max(5000).optional(),
    qrEnabled: z.boolean().optional().default(true),
    faceVerificationEnabled: z.boolean().optional().default(false),
    gpsVerificationEnabled: z.boolean().optional().default(true),
    manualAttendanceEnabled: z.boolean().optional().default(true),
  })
  .refine((data) => data.scheduledEnd > data.scheduledStart, {
    message: 'Scheduled end time must be after scheduled start time',
    path: ['scheduledEnd'],
  });

export const updateAttendanceSessionSchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    description: z.string().trim().max(1000).optional().nullable(),
    classroomId: z.string().uuid().optional().nullable(),
    sessionDate: z.coerce.date().optional(),
    scheduledStart: z.coerce.date().optional(),
    scheduledEnd: z.coerce.date().optional(),
    geofenceLatitude: z.number().min(-90.0).max(90.0).optional(),
    geofenceLongitude: z.number().min(-180.0).max(180.0).optional(),
    geofenceRadius: z.number().positive().max(5000).optional(),
    allowedAttendanceMethods: z.array(z.nativeEnum(AttendanceMethod)).optional(),
    qrEnabled: z.boolean().optional(),
    faceVerificationEnabled: z.boolean().optional(),
    gpsVerificationEnabled: z.boolean().optional(),
    manualAttendanceEnabled: z.boolean().optional(),
  })
  .refine(
    (data) => {
      if (data.scheduledStart && data.scheduledEnd) {
        return data.scheduledEnd > data.scheduledStart;
      }
      return true;
    },
    {
      message: 'Scheduled end time must be after scheduled start time',
      path: ['scheduledEnd'],
    }
  );

export const attendanceSessionQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  search: z.string().trim().optional(),
  subjectOfferingId: z.string().uuid().optional(),
  teacherAssignmentId: z.string().uuid().optional(),
  teacherMembershipId: z.string().uuid().optional(),
  classSectionId: z.string().uuid().optional(),
  classroomId: z.string().uuid().optional(),
  status: z.nativeEnum(SessionStatus).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export type CreateAttendanceSessionDto = z.infer<typeof createAttendanceSessionSchema>;
export type UpdateAttendanceSessionDto = z.infer<typeof updateAttendanceSessionSchema>;
export type AttendanceSessionQueryDto = z.infer<typeof attendanceSessionQuerySchema>;
