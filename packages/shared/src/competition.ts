import { z } from 'zod';
import { playerSchema } from './player';

// Einstellungen je Art des Wettbewerbs (Spalte competitions.settings)
export const tournamentSettingsSchema = z.strictObject({
    groupCount: z.number().int().min(1),
    advancingTeamsPerGroup: z.number().int().min(1),
    trackPlayerShots: z.boolean(),
});

export const leagueSettingsSchema = z.strictObject({
    finalFourSeeds: z.number().int().min(0),        // 0 = kein Final Four
    highlightTopSlots: z.number().int().min(0),     // nur Anzeige: so viele Plaetze oben hervorheben
    promotionSlots: z.number().int().min(0),
    relegationSlots: z.number().int().min(0),
});

export const cupSettingsSchema = z.strictObject({});

export type TournamentSettings = z.infer<typeof tournamentSettingsSchema>;
export type LeagueSettings = z.infer<typeof leagueSettingsSchema>;

export const competitionTypeSchema = z.enum(['tournament', 'league', 'cup']);
export const stageTypeSchema = z.enum(['group', 'ko', 'season', 'final_four', 'cup_round']);

const teamSchema = z.object({
    id: z.uuid(),
    name: z.string(),
    shortName: z.string().nullable(),
    logoId: z.uuid().nullable(),
    withdrawn: z.boolean(),
    players: z.array(playerSchema),
});

const matchupSchema = z.object({
    id: z.uuid(),
    team1Id: z.uuid().nullable(),           // leer: steht noch nicht fest
    team2Id: z.uuid().nullable(),
    isBye: z.boolean(),
});

const stageSchema = z.object({
    id: z.uuid(),
    type: stageTypeSchema,
    name: z.string(),
    bestOf: z.number(),
    teamIds: z.array(z.uuid()),             // Gruppeneinteilung, sonst leer
    matchups: z.array(matchupSchema),
});

const competitionFields = z.object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
    season: z.string().nullable(),
    division: z.number().nullable(),
    date: z.date().nullable(),
    isRanked: z.boolean(),
});

export const competitionSchema = z.discriminatedUnion('type', [
    competitionFields.extend({ type: z.literal('tournament'), settings: tournamentSettingsSchema }),
    competitionFields.extend({ type: z.literal('league'), settings: leagueSettingsSchema }),
    competitionFields.extend({ type: z.literal('cup'), settings: cupSettingsSchema }),
]);

export const competitionDetailSchema = z.object({
    competition: competitionSchema,
    teams: z.array(teamSchema),
    stages: z.array(stageSchema),
});

export type Competition = z.infer<typeof competitionSchema>;
export type CompetitionDetail = z.infer<typeof competitionDetailSchema>;
