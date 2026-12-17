import { z } from 'zod';

export const grantConsentSchema = z.object({
  studentMembershipId: z.string().uuid('Student membership ID must be a valid UUID').optional(),
  consentVersion: z
    .string()
    .trim()
    .min(1, 'Consent version is required')
    .max(32, 'Consent version cannot exceed 32 characters')
    .default('v1.0'),
  purpose: z
    .string()
    .trim()
    .min(5, 'Consent purpose must be at least 5 characters')
    .max(255, 'Consent purpose cannot exceed 255 characters')
    .default('Facial biometric recognition for automated institutional attendance verification'),
});

export const withdrawConsentSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(255, 'Withdrawal reason cannot exceed 255 characters')
    .optional(),
});

export type GrantConsentDto = z.infer<typeof grantConsentSchema>;
export type WithdrawConsentDto = z.infer<typeof withdrawConsentSchema>;
