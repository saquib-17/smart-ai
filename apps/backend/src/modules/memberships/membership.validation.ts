import { z } from 'zod';
import { MembershipStatus } from '@prisma/client';

export const createMembershipSchema = z
  .object({
    userId: z.string().uuid('Invalid user ID').optional(),
    email: z.string().email('Invalid email address').optional(),
    roleId: z.string().uuid('Invalid role ID'),
    memberNumber: z.string().trim().max(64).optional(),
    status: z.nativeEnum(MembershipStatus).default(MembershipStatus.ACTIVE),
  })
  .refine((data) => data.userId || data.email, {
    message: 'Either userId or email must be provided to add a member',
    path: ['userId'],
  });

export const membershipQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  roleId: z.string().uuid().optional(),
  status: z.nativeEnum(MembershipStatus).optional(),
  search: z.string().trim().optional(),
});

export const changeMembershipRoleSchema = z.object({
  roleId: z.string().uuid('Invalid role ID format'),
});

export const membershipStatusReasonSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export const membershipIdParamSchema = z.object({
  id: z.string().uuid('Invalid membership ID format'),
});

export type CreateMembershipDto = z.infer<typeof createMembershipSchema>;
export type MembershipQueryDto = z.infer<typeof membershipQuerySchema>;
export type ChangeMembershipRoleDto = z.infer<typeof changeMembershipRoleSchema>;
export type MembershipStatusReasonDto = z.infer<typeof membershipStatusReasonSchema>;
