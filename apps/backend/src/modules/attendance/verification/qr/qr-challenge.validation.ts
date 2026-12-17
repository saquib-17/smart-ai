import { z } from 'zod';
import { QrChallengeStatus } from '@prisma/client';

export const generateQrChallengeSchema = z.object({
  attendanceSessionId: z.string().uuid('Attendance session ID must be a valid UUID'),
  validitySeconds: z.coerce
    .number()
    .int()
    .min(10, 'Validity must be at least 10 seconds')
    .max(300, 'Validity cannot exceed 300 seconds (5 minutes)')
    .optional()
    .default(60),
});

export const validateQrChallengeSchema = z.object({
  attendanceSessionId: z.string().uuid('Attendance session ID must be a valid UUID'),
  nonce: z.string().min(16, 'Nonce must be at least 16 characters').max(128, 'Nonce too long'),
});

export const revokeQrChallengeSchema = z.object({
  reason: z.string().trim().max(255).optional(),
});

export const qrChallengeQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  status: z.nativeEnum(QrChallengeStatus).optional(),
});

export type GenerateQrChallengeDto = z.infer<typeof generateQrChallengeSchema>;
export type ValidateQrChallengeDto = z.infer<typeof validateQrChallengeSchema>;
export type RevokeQrChallengeDto = z.infer<typeof revokeQrChallengeSchema>;
export type QrChallengeQueryDto = z.infer<typeof qrChallengeQuerySchema>;
