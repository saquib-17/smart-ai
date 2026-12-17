import { z } from 'zod';

export const createInstitutionSchema = z.object({
  name: z.string().trim().min(2, 'Institution name must be at least 2 characters').max(255),
  code: z
    .string()
    .trim()
    .min(2, 'Institution code must be at least 2 characters')
    .max(32)
    .toUpperCase(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'Slug must consist of lowercase letters, numbers, and hyphens')
    .optional(),
  emailDomain: z.string().trim().max(128).optional(),
  logoUrl: z.string().url('Logo URL must be a valid URL').optional().or(z.literal('')),
  address: z.string().trim().optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  country: z.string().trim().max(100).default('India'),
  timezone: z.string().trim().max(64).default('Asia/Kolkata'),
  settings: z
    .object({
      default_geofence_radius: z.number().positive().default(35.0),
      default_session_duration_minutes: z.number().int().positive().default(45),
      attendance_threshold_percentage: z.number().min(0).max(100).default(75.0),
      allowed_methods: z.array(z.string()).default(['BIOMETRIC_GPS', 'DYNAMIC_QR', 'MANUAL']),
    })
    .passthrough()
    .optional(),
});

export const updateInstitutionSchema = z.object({
  name: z.string().trim().min(2).max(255).optional(),
  emailDomain: z.string().trim().max(128).optional(),
  logoUrl: z.string().url().optional().or(z.literal('')),
  address: z.string().trim().optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  country: z.string().trim().max(100).optional(),
  timezone: z.string().trim().max(64).optional(),
  settings: z
    .object({
      default_geofence_radius: z.number().positive().optional(),
      default_session_duration_minutes: z.number().int().positive().optional(),
      attendance_threshold_percentage: z.number().min(0).max(100).optional(),
      allowed_methods: z.array(z.string()).optional(),
    })
    .passthrough()
    .optional(),
});

export const institutionQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

export const institutionStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'isActive boolean flag is required' }),
  reason: z.string().trim().max(500).optional(),
});

export const institutionIdParamSchema = z.object({
  id: z.string().uuid('Invalid institution ID format'),
});

export type CreateInstitutionDto = z.infer<typeof createInstitutionSchema>;
export type UpdateInstitutionDto = z.infer<typeof updateInstitutionSchema>;
export type InstitutionQueryDto = z.infer<typeof institutionQuerySchema>;
export type InstitutionStatusDto = z.infer<typeof institutionStatusSchema>;
