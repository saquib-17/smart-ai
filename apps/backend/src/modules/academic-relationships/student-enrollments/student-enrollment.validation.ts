import { z } from 'zod';
import { EnrollmentStatus } from '@prisma/client';

export const createStudentEnrollmentSchema = z.object({
  studentMembershipId: z.string().uuid('studentMembershipId must be a valid UUID'),
  classSectionId: z.string().uuid('classSectionId must be a valid UUID'),
  programId: z.string().uuid('programId must be a valid UUID').optional(),
  academicYearId: z.string().uuid('academicYearId must be a valid UUID').optional(),
  semesterId: z.string().uuid('semesterId must be a valid UUID').optional(),
  rollNumber: z.string().trim().min(1, 'rollNumber must be at least 1 character').max(64),
  status: z.nativeEnum(EnrollmentStatus).optional().default(EnrollmentStatus.ACTIVE),
  enrolledAt: z.coerce.date().optional(),
});

export const updateStudentEnrollmentSchema = z.object({
  rollNumber: z.string().trim().min(1).max(64).optional(),
  classSectionId: z.string().uuid().optional(),
  status: z.nativeEnum(EnrollmentStatus).optional(),
  completedAt: z.coerce.date().optional().nullable(),
});

export const updateEnrollmentStatusSchema = z.object({
  status: z.nativeEnum(EnrollmentStatus),
  completedAt: z.coerce.date().optional().nullable(),
});

export const studentEnrollmentQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  search: z.string().trim().optional(),
  studentMembershipId: z.string().uuid().optional(),
  programId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  semesterId: z.string().uuid().optional(),
  classSectionId: z.string().uuid().optional(),
  status: z.nativeEnum(EnrollmentStatus).optional(),
});

export type CreateStudentEnrollmentDto = z.infer<typeof createStudentEnrollmentSchema>;
export type UpdateStudentEnrollmentDto = z.infer<typeof updateStudentEnrollmentSchema>;
export type UpdateEnrollmentStatusDto = z.infer<typeof updateEnrollmentStatusSchema>;
export type StudentEnrollmentQueryDto = z.infer<typeof studentEnrollmentQuerySchema>;
