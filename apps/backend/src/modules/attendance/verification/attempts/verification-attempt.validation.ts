import { z } from 'zod';
import { VerificationMethod, AttemptResult } from '@prisma/client';

export const verificationAttemptQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  attendanceSessionId: z.string().uuid().optional(),
  studentEnrollmentId: z.string().uuid().optional(),
  attendanceRecordId: z.string().uuid().optional(),
  verificationMethod: z.nativeEnum(VerificationMethod).optional(),
  result: z.nativeEnum(AttemptResult).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export type VerificationAttemptQueryDto = z.infer<typeof verificationAttemptQuerySchema>;
