import { z } from 'zod';
import { RoleScope } from '@prisma/client';

export const roleQuerySchema = z.object({
  scope: z.nativeEnum(RoleScope).optional(),
  isSystem: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

export const roleIdParamSchema = z.object({
  id: z.string().uuid('Invalid role ID format'),
});

export type RoleQueryDto = z.infer<typeof roleQuerySchema>;
