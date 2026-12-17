import { z } from 'zod';
import { SubjectType } from '@prisma/client';

export const createSubjectSchema = z.object({
  departmentId: z.string().uuid('departmentId must be a valid UUID'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(255),
  code: z
    .string()
    .trim()
    .min(2, 'Code must be at least 2 characters')
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code must contain only alphanumeric characters, underscores or hyphens')
    .transform((val) => val.toUpperCase()),
  description: z.string().trim().max(1000).optional().nullable(),
  credits: z.coerce.number().int().min(1, 'Credits must be at least 1').max(10, 'Credits cannot exceed 10').optional().default(4),
  type: z.nativeEnum(SubjectType).optional().default(SubjectType.THEORY),
  isActive: z.boolean().optional().default(true),
});

export const updateSubjectSchema = z.object({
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
  description: z.string().trim().max(1000).optional().nullable(),
  credits: z.coerce.number().int().min(1).max(10).optional(),
  type: z.nativeEnum(SubjectType).optional(),
  isActive: z.boolean().optional(),
});

export const subjectQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  search: z.string().trim().optional(),
  departmentId: z.string().uuid().optional(),
  type: z.nativeEnum(SubjectType).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

export type CreateSubjectDto = z.infer<typeof createSubjectSchema>;
export type UpdateSubjectDto = z.infer<typeof updateSubjectSchema>;
export type SubjectQueryDto = z.infer<typeof subjectQuerySchema>;
