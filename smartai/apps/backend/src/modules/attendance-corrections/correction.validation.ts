import { z } from 'zod';
import { AttendanceStatus, CorrectionRequestStatus } from '@prisma/client';

export const createCorrectionRequestSchema = z.object({
  attendanceRecordId: z.string().uuid({ message: 'Valid attendanceRecordId UUID required' }),
  requestedStatus: z.nativeEnum(AttendanceStatus).default(AttendanceStatus.PRESENT),
  reason: z
    .string()
    .min(5, { message: 'Reason must be at least 5 characters long' })
    .max(1000, { message: 'Reason cannot exceed 1000 characters' }),
});

export const reviewCorrectionRequestSchema = z.object({
  remarks: z.string().max(500, { message: 'Reviewer remarks cannot exceed 500 characters' }).optional(),
});

export const correctionRequestQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.nativeEnum(CorrectionRequestStatus).optional(),
  studentEnrollmentId: z.string().uuid().optional(),
  studentMembershipId: z.string().uuid().optional(),
  attendanceRecordId: z.string().uuid().optional(),
  subjectOfferingId: z.string().uuid().optional(),
});

export const correctionRequestIdParamSchema = z.object({
  id: z.string().uuid({ message: 'Invalid correction request ID format (UUID required)' }),
});

export type CreateCorrectionRequestInput = z.infer<typeof createCorrectionRequestSchema>;
export type ReviewCorrectionRequestInput = z.infer<typeof reviewCorrectionRequestSchema>;
export type CorrectionRequestQuery = z.infer<typeof correctionRequestQuerySchema>;
