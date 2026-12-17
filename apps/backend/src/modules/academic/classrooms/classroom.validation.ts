import { z } from 'zod';
import { ClassroomType } from '@prisma/client';

export const createClassroomSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  code: z
    .string()
    .trim()
    .min(2, 'Code must be at least 2 characters')
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code must contain only alphanumeric characters, underscores or hyphens')
    .transform((val) => val.toUpperCase()),
  building: z.string().trim().max(100).optional().nullable(),
  floor: z.coerce.number().int().min(-5).max(100).optional().nullable(),
  roomNumber: z.string().trim().max(32).optional().nullable(),
  capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1').max(1000, 'Capacity cannot exceed 1000').optional().default(60),
  latitude: z.coerce.number().min(-90, 'Latitude must be between -90 and 90').max(90, 'Latitude must be between -90 and 90'),
  longitude: z.coerce.number().min(-180, 'Longitude must be between -180 and 180').max(180, 'Longitude must be between -180 and 180'),
  geofenceRadius: z.coerce.number().min(5.0, 'Geofence radius must be at least 5.0m').max(500.0, 'Geofence radius cannot exceed 500.0m').optional().default(35.0),
  type: z.nativeEnum(ClassroomType).optional().default(ClassroomType.LECTURE_HALL),
  isActive: z.boolean().optional().default(true),
});

export const updateClassroomSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code must contain only alphanumeric characters, underscores or hyphens')
    .transform((val) => val.toUpperCase())
    .optional(),
  building: z.string().trim().max(100).optional().nullable(),
  floor: z.coerce.number().int().min(-5).max(100).optional().nullable(),
  roomNumber: z.string().trim().max(32).optional().nullable(),
  capacity: z.coerce.number().int().min(1).max(1000).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  geofenceRadius: z.coerce.number().min(5.0).max(500.0).optional(),
  type: z.nativeEnum(ClassroomType).optional(),
  isActive: z.boolean().optional(),
});

export const classroomQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  search: z.string().trim().optional(),
  building: z.string().trim().optional(),
  type: z.nativeEnum(ClassroomType).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

export type CreateClassroomDto = z.infer<typeof createClassroomSchema>;
export type UpdateClassroomDto = z.infer<typeof updateClassroomSchema>;
export type ClassroomQueryDto = z.infer<typeof classroomQuerySchema>;
