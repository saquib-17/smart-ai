import { z } from 'zod';
import { TermType } from '@prisma/client';

export const createSemesterSchema = z
  .object({
    programId: z.string().uuid('programId must be a valid UUID'),
    academicYearId: z.string().uuid('academicYearId must be a valid UUID'),
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    semesterNumber: z.coerce.number().int().min(1, 'semesterNumber must be at least 1').max(20),
    term: z.nativeEnum(TermType),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    isActive: z.boolean().optional().default(true),
  })
  .refine((data) => data.startDate < data.endDate, {
    message: 'startDate must be strictly before endDate',
    path: ['endDate'],
  });

export const updateSemesterSchema = z
  .object({
    programId: z.string().uuid().optional(),
    academicYearId: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(100).optional(),
    semesterNumber: z.coerce.number().int().min(1).max(20).optional(),
    term: z.nativeEnum(TermType).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return data.startDate < data.endDate;
      }
      return true;
    },
    {
      message: 'startDate must be strictly before endDate',
      path: ['endDate'],
    }
  );

export const semesterQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  search: z.string().trim().optional(),
  programId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  term: z.nativeEnum(TermType).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

export type CreateSemesterDto = z.infer<typeof createSemesterSchema>;
export type UpdateSemesterDto = z.infer<typeof updateSemesterSchema>;
export type SemesterQueryDto = z.infer<typeof semesterQuerySchema>;
