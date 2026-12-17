import { z } from 'zod';
import { NotificationType, NotificationChannel } from '@prisma/client';

export const notificationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  isRead: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
  type: z.nativeEnum(NotificationType).optional(),
  channel: z.nativeEnum(NotificationChannel).optional(),
  includeExpired: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .default('false'),
});

export const notificationIdParamSchema = z.object({
  id: z.string().uuid({ message: 'Invalid notification ID format (UUID required)' }),
});

export type NotificationQuery = z.infer<typeof notificationQuerySchema>;
