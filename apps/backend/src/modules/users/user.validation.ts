import { z } from 'zod';
import { MembershipStatus } from '@prisma/client';

export const userQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  roleId: z.string().uuid().optional(),
  roleCode: z.string().trim().optional(),
  status: z.nativeEnum(MembershipStatus).optional(),
});

export const updateUserProfileSchema = z.object({
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
  phone: z.string().trim().max(32).optional().or(z.literal('')),
  avatarUrl: z.string().url().optional().or(z.literal('')),
});

export const userIdParamSchema = z.object({
  id: z.string().uuid('Invalid user ID format'),
});

export type UserQueryDto = z.infer<typeof userQuerySchema>;
export type UpdateUserProfileDto = z.infer<typeof updateUserProfileSchema>;
