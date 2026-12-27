import { z } from 'zod';

export const playerSchema = z.object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
    imageId: z.uuid().nullable(),
});
export type Player = z.infer<typeof playerSchema>;
