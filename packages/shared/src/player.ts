import { z } from 'zod';

export const playerSchema = z.object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
    imageId: z.uuid().nullable(),
});
export type Player = z.infer<typeof playerSchema>;

export const playerUpdateSchema = z.object({ name: z.string().trim().min(1).max(80) });
export const playerMergeSchema = z.object({ intoPlayerId: z.uuid() });
