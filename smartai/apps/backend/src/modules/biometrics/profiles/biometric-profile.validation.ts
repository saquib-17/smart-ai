import { z } from 'zod';

export const enrollBiometricProfileSchema = z.object({
  studentMembershipId: z
    .string()
    .uuid('Student membership ID must be a valid UUID')
    .optional(),
  faceImageBase64: z
    .string()
    .min(100, 'Image payload too short to be a valid image')
    .refine(
      (val) => {
        // Strip data:image/...;base64, prefix if present
        const parts = val.split(',');
        const base64Data = (parts.length > 1 ? parts[1] || '' : val).trim();
        try {
          return Buffer.from(base64Data, 'base64').length > 0;
        } catch {
          return false;
        }
      },
      { message: 'Invalid base64-encoded image string' }
    ),
  replaceExisting: z.boolean().optional().default(false),
});

export type EnrollBiometricProfileDto = z.infer<typeof enrollBiometricProfileSchema>;

