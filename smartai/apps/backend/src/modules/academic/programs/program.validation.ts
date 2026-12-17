import { z } from 'zod';
import { DegreeType } from '@prisma/client';

export const createProgramSchema = z.object({
  departmentId: z.string().uuid('departmentId must be a valid UUID'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(255),
  code: z
    .string()
    .trim()
    .min(2, 'Code must be at least 2 characters')
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code must contain only alphanumeric characters, underscores or hyphens')
    .transform((val) => val.toUpperCase()),
  degreeType: z.nativeEnum(DegreeType).optional().default(DegreeType.POSTGRADUATE),
  durationYears: z.coerce.number().int().min(1, 'Duration must be at least 1 year').max(10).optional().default(2),
  totalSemesters: z.coerce.number().int().min(1, 'Total semesters must be at least 1').max(20).optional().default(4),
  description: z.string().trim().max(1000).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const updateProgramSchema = z.object({
  departmentId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(255).optional(),
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code must contain only alphanumeric characters, underscores or hyphens')
    .transform((val) => val.toUpperCase())
    .optional(),
  degreeType: z.nativeEnum(DegreeType).optional(),
  durationYears: z.coerce.number().int().min(1).max(10).optional(),
  totalSemesters: z.coerce.number().int().min(1).max(20).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const programQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  search: z.string().trim().optional(),
  departmentId: z.string().uuid().optional(),
  degreeType: z.nativeEnum(DegreeType).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

export type CreateProgramDto = z.infer<typeof createProgramSchema>;
export type UpdateProgramDto = z.infer<typeof updateProgramSchema>;
export type ProgramQueryDto = z.infer<typeof programQuerySchema>;
