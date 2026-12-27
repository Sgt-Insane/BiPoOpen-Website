import { z } from 'zod';
import { playerSchema } from './player';

export const shotCreateSchema = z.object({
    // Jede Person des Teams trinkt einen
    shots: z.array(z.object({
        name: z.string().trim().min(1).max(80),
        teamName: z.string().trim().max(80).nullish(),
        opponentName: z.string().trim().max(80).nullish(),
    })).min(1).max(10),
    gameId: z.uuid().nullish(),         // darf auf ein Spiel zeigen, das der Knecht erst spaeter speichert
    isDrunk: z.boolean(),               // gleich getrunken oder "Später"
});

export const shotUpdateSchema = z.object({ isDrunk: z.boolean() });
export const shotQuerySchema = z.object({ open: z.stringbool().optional() });

export const shotSchema = z.object({
    id: z.uuid(),
    player: playerSchema,
    gameId: z.uuid().nullable(),
    teamName: z.string().nullable(),
    opponentName: z.string().nullable(),
    reason: z.string(),
    createdAt: z.date(),
    drunkAt: z.date().nullable(),
});

export type Shot = z.infer<typeof shotSchema>;
export type ShotCreate = z.infer<typeof shotCreateSchema>;
