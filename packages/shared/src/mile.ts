import { z } from 'zod';
import { playerSchema } from './player';
import type { StatGame, StatPlayer } from './stats/statGame';

// Wer ein offenes Spiel, ein Liga- oder Cupspiel ohne Treffer beendet, schuldet eine nackte Meile
export const getMileDebtors = (kind: StatGame['kind'], players: StatPlayer[]): string[] =>
    kind === 'tournament' ? [] : players.flatMap(({ id, hits }) => (id && !hits ? [id] : []));

export const mileRunSchema = z.object({
    id: z.uuid(),
    player: playerSchema,
    gameId: z.uuid().nullable(),        // aeltere Meilen haben kein bekanntes Spiel
    completedAt: z.date(),
});
export const milesSchema = z.object({
    open: z.array(z.object({ player: playerSchema, gameIds: z.array(z.uuid()) })),     // meiste zuerst, neueste Spiele zuerst
    runs: z.array(mileRunSchema),       // neueste zuerst
});
export const mileRunCreateSchema = z.object({ playerId: z.uuid(), gameId: z.uuid().nullish(), completedAt: z.iso.date() });

export type MileRun = z.infer<typeof mileRunSchema>;
export type Miles = z.infer<typeof milesSchema>;
export type MileRunCreate = z.infer<typeof mileRunCreateSchema>;

// Was ein Spieler noch schuldet
export const playerDebtsSchema = z.object({ miles: z.number(), shots: z.number() });
export type PlayerDebts = z.infer<typeof playerDebtsSchema>;
