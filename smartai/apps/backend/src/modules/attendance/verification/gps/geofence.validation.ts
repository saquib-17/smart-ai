import { z } from 'zod';

export const verifyGpsSchema = z.object({
  attendanceSessionId: z.string().uuid('Attendance session ID must be a valid UUID'),
  latitude: z
    .number({ required_error: 'Latitude is required' })
    .min(-90, 'Latitude must be between -90 and 90 degrees')
    .max(90, 'Latitude must be between -90 and 90 degrees'),
  longitude: z
    .number({ required_error: 'Longitude is required' })
    .min(-180, 'Longitude must be between -180 and 180 degrees')
    .max(180, 'Longitude must be between -180 and 180 degrees'),
});

export type VerifyGpsDto = z.infer<typeof verifyGpsSchema>;
