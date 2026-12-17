import { z } from 'zod';
import { AssignmentStatus } from '@prisma/client';

export const createTeacherAssignmentSchema = z.object({
  subjectOfferingId: z.string().uuid('Subject Offering ID must be a valid UUID'),
  teacherMembershipId: z.string().uuid('Teacher Membership ID must be a valid UUID'),
  isPrimary: z.boolean().optional().default(true),
  status: z.nativeEnum(AssignmentStatus).optional().default(AssignmentStatus.ACTIVE),
  assignedAt: z.coerce.date().optional(),
  endDate: z.coerce.date().optional().nullable(),
});

export const updateTeacherAssignmentSchema = z.object({
  isPrimary: z.boolean().optional(),
  status: z.nativeEnum(AssignmentStatus).optional(),
  endDate: z.coerce.date().optional().nullable(),
});

export const updateAssignmentStatusSchema = z.object({
  status: z.nativeEnum(AssignmentStatus),
  endDate: z.coerce.date().optional().nullable(),
});

export const teacherAssignmentQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  search: z.string().trim().optional(),
  teacherMembershipId: z.string().uuid().optional(),
  subjectOfferingId: z.string().uuid().optional(),
  isPrimary: z
    .string()
    .optional()
    .transform((val) => (val === 'true' ? true : val === 'false' ? false : undefined)),
  status: z.nativeEnum(AssignmentStatus).optional(),
});

export type CreateTeacherAssignmentDto = z.infer<typeof createTeacherAssignmentSchema>;
export type UpdateTeacherAssignmentDto = z.infer<typeof updateTeacherAssignmentSchema>;
export type UpdateAssignmentStatusDto = z.infer<typeof updateAssignmentStatusSchema>;
export type TeacherAssignmentQueryDto = z.infer<typeof teacherAssignmentQuerySchema>;
