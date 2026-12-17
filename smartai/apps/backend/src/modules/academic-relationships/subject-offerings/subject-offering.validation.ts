import { z } from 'zod';
import { OfferingStatus } from '@prisma/client';

export const createSubjectOfferingSchema = z.object({
  subjectId: z.string().uuid('Subject ID must be a valid UUID'),
  classSectionId: z.string().uuid('Class Section ID must be a valid UUID'),
  code: z.string().trim().max(64).optional(),
  status: z.nativeEnum(OfferingStatus).optional().default(OfferingStatus.ACTIVE),
});

export const updateSubjectOfferingSchema = z.object({
  code: z.string().trim().max(64).optional().nullable(),
  status: z.nativeEnum(OfferingStatus).optional(),
});

export const updateOfferingStatusSchema = z.object({
  status: z.nativeEnum(OfferingStatus),
});

export const subjectOfferingQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  search: z.string().trim().optional(),
  subjectId: z.string().uuid().optional(),
  classSectionId: z.string().uuid().optional(),
  status: z.nativeEnum(OfferingStatus).optional(),
});

export type CreateSubjectOfferingDto = z.infer<typeof createSubjectOfferingSchema>;
export type UpdateSubjectOfferingDto = z.infer<typeof updateSubjectOfferingSchema>;
export type UpdateOfferingStatusDto = z.infer<typeof updateOfferingStatusSchema>;
export type SubjectOfferingQueryDto = z.infer<typeof subjectOfferingQuerySchema>;
