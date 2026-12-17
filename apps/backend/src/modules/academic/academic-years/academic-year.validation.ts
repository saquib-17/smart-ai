import { z } from 'zod';

export const createAcademicYearSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(64),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    isCurrent: z.boolean().optional().default(false),
    isActive: z.boolean().optional().default(true),
  })
  .refine((data) => data.startDate < data.endDate, {
    message: 'startDate must be strictly before endDate',
    path: ['endDate'],
  });

export const updateAcademicYearSchema = z
  .object({
    name: z.string().trim().min(2).max(64).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    isCurrent: z.boolean().optional(),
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

export const academicYearQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  search: z.string().trim().optional(),
  isCurrent: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

export type CreateAcademicYearDto = z.infer<typeof createAcademicYearSchema>;
export type UpdateAcademicYearDto = z.infer<typeof updateAcademicYearSchema>;
export type AcademicYearQueryDto = z.infer<typeof academicYearQuerySchema>;
