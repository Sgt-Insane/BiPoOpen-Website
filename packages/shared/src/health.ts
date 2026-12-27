import { z } from 'zod';

// Antwort von GET /api/health
export const healthSchema = z.object({
    status: z.literal('ok'),
    time: z.number(),
});

export type Health = z.infer<typeof healthSchema>;
