import { z } from 'zod';
import { competitionTypeSchema } from '../competition';
import { playerSchema } from '../player';

// Eingaben und Antworten der API zu Statistik, Tabellen und Elo. Filter sind optional, Vorgaben setzt die API:
// Mit .default() wuerde der typisierte Client jeden Filter verlangen.

const tally = { games: z.number(), wins: z.number(), losses: z.number() };      // Rest: Unentschieden

const eloPointSchema = z.object({ gameId: z.uuid(), time: z.number(), rating: z.number(), delta: z.number(), won: z.boolean() });

// Spielersuche: Rating und gewertete Spiele reichen auch fuer die Elo-Vorschau beim Eintragen
export const playerListSchema = z.array(playerSchema.extend({
    gameCount: z.number(),
    elo: z.object({ rating: z.number(), games: z.number() }).nullable(),    // null = noch kein gewertetes Spiel
}));

export const rankingQuerySchema = z.object({ mode: z.enum(['players', 'teams']).optional() });

const rankingEntrySchema = z.object({
    players: z.array(playerSchema),
    rank: z.number().nullable(),
    trend: z.number().nullable(),
    rating: z.number(),
    ratingChange: z.number(),
    peak: z.number(),
    games: z.number(),
    wins: z.number(),
    lastPlayedAt: z.number(),
    favoritePartner: playerSchema.nullable(),
    recent: z.array(eloPointSchema),
});
export const rankingSchema = z.object({ active: z.array(rankingEntrySchema), inactive: z.array(rankingEntrySchema) });
export type Ranking = z.infer<typeof rankingSchema>;

export const standingsSchema = z.object({
    tables: z.array(z.object({
        stageId: z.uuid(),
        rows: z.array(z.object({ teamId: z.uuid(), place: z.number(), ...tally, hits: z.number(), hitsAgainst: z.number(), withdrawn: z.boolean() })),
    })),
    matchups: z.array(z.object({ matchupId: z.uuid(), wins: z.tuple([z.number(), z.number()]), winnerTeamId: z.uuid().nullable() })),
    ranking: z.array(z.uuid()),             // Teams, Sieger zuerst. Leer, solange das Finale nicht entschieden ist
});

export const playerStatsQuerySchema = z.object({
    period: z.enum(['1m', '3m', '6m', '1y', 'all']).optional(),
    format: z.enum(['1v1', '2v2', 'all']).optional(),
});

export const playerProfileSchema = z.object({
    player: playerSchema,
    // Kopfbereich: immer ueber alle Spiele
    gameCount: z.number(),
    firstGameAt: z.number().nullable(),
    elo: z.object({
        rank: z.number().nullable(),        // null = nicht in der Liste
        isInactive: z.boolean(),            // genug Spiele, aber laenger nicht gespielt
        rating: z.number(),
        peak: z.number(),
        games: z.number(),
        history: z.array(eloPointSchema),   // aeltestes zuerst
    }).nullable(),
    days: z.array(z.object({ date: z.number(), games: z.number(), wins: z.number() })),     // Mitternacht UTC, nur Tage mit Spielen
    competitions: z.array(z.object({        // Liga, Pokal und Turniere, neueste zuerst
        competition: z.object({ id: z.uuid(), type: competitionTypeSchema, name: z.string(), slug: z.string(), season: z.string().nullable(), division: z.number().nullable() }),
        team: z.object({ id: z.uuid(), name: z.string(), logoId: z.uuid().nullable() }),
        place: z.number().nullable(),       // null = steht noch nicht fest
        isFinished: z.boolean(),            // Finale entschieden
        withdrawn: z.boolean(),
    })),
    // Kennzahlen im gewaehlten Zeitraum
    stats: z.object({
        ...tally,
        hits: z.number(),
        gamesWithHits: z.number(),          // Spiele, in denen die Treffer erfasst wurden, fuer den Schnitt
        currentWinStreak: z.number(),
        bestWinStreak: z.number(),
        longestLosingStreak: z.number(),
        recentForm: z.array(z.enum(['W', 'L', 'D'])),
        categories: z.array(z.object({
            category: z.enum(['open-1v1', 'open-2v2', 'open-other', 'league', 'cup', 'tournament']), ...tally, hits: z.number(), gamesWithHits: z.number(),
        })),
        opponents: z.array(z.object({ players: z.array(playerSchema), ...tally })),
        partners: z.array(z.object({ player: playerSchema, ...tally })),
        timeOfDay: z.array(z.object({ fromHour: z.number(), ...tally })),
        fastestWinMinutes: z.number().nullable(),
    }),
});
export type PlayerProfile = z.infer<typeof playerProfileSchema>;
