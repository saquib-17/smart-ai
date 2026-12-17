import { z } from 'zod';

export const dateRangeAnalyticsQuerySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Start date must be in YYYY-MM-DD format'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'End date must be in YYYY-MM-DD format'),
  classSectionId: z.string().uuid().optional(),
  subjectOfferingId: z.string().uuid().optional(),
});

export type DateRangeAnalyticsQueryDto = z.infer<typeof dateRangeAnalyticsQuerySchema>;
