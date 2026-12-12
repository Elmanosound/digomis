import { z } from 'zod';

export const UpdateProfileSchema = z.object({
  phone: z.string().trim().max(20).nullable(),
});
