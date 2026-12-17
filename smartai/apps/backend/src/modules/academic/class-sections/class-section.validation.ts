import { z } from 'zod';

export const createClassSectionSchema = z.object({
  semesterId: z.string().uuid('semesterId must be a valid UUID'),
  programId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'Name must be at least 1 character').max(64),
  code: z.string().trim().max(32).optional().nullable(),
  capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1').max(500, 'Capacity cannot exceed 500').optional().default(60),
  isActive: z.boolean().optional().default(true),
});

export const updateClassSectionSchema = z.object({
  name: z.string().trim().min(1).max(64).optional(),
  code: z.string().trim().max(32).optional().nullable(),
  capacity: z.coerce.number().int().min(1).max(500).optional(),
  isActive: z.boolean().optional(),
});

export const classSectionQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  search: z.string().trim().optional(),
  programId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  semesterId: z.string().uuid().optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

export type CreateClassSectionDto = z.infer<typeof createClassSectionSchema>;
export type UpdateClassSectionDto = z.infer<typeof updateClassSectionSchema>;
export type ClassSectionQueryDto = z.infer<typeof classSectionQuerySchema>;
