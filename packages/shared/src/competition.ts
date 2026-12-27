import { z } from 'zod';
import { dateTimeSchema } from './date';
import { playerSchema } from './player';

// Einstellungen je Art des Wettbewerbs (Spalte competitions.settings)
export const tournamentSettingsSchema = z.strictObject({
    groupCount: z.number().int().min(1),
    advancingTeamsPerGroup: z.number().int().min(1),
    trackPlayerShots: z.boolean(),
    hasScores: z.boolean(),                         // false: nur die Sieger sind erfasst, alle Spiele stehen als 10:0 drin (2020)
});

export const leagueSettingsSchema = z.strictObject({
    finalFourSeeds: z.union([z.literal(0), z.literal(4)]),      // 0 = kein Final Four
    highlightTopSlots: z.number().int().min(0),     // nur Anzeige: so viele Plaetze oben hervorheben
    promotionSlots: z.number().int().min(0),
    relegationSlots: z.number().int().min(0),
});

export const cupSettingsSchema = z.strictObject({});

export type TournamentSettings = z.infer<typeof tournamentSettingsSchema>;
export type LeagueSettings = z.infer<typeof leagueSettingsSchema>;

export const competitionTypeSchema = z.enum(['tournament', 'league', 'cup']);
export type CompetitionType = z.infer<typeof competitionTypeSchema>;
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
    startsAt: z.date().nullable(),          // Turnier: Beginn, gilt fuer Spiele ohne eigene Uhrzeit
    isNext: z.boolean(),                    // das naechste Turnier: Countdown auf der Startseite
    isRegistrationOpen: z.boolean(),
    info: z.string().nullable(),            // Hinweise zum Turnier
    isRanked: z.boolean(),
    locationId: z.uuid().nullable(),        // Turnier: Spiele ohne eigenen Ort finden hier statt
});

export const competitionSchema = z.discriminatedUnion('type', [
    competitionFields.extend({ type: z.literal('tournament'), settings: tournamentSettingsSchema }),
    competitionFields.extend({ type: z.literal('league'), settings: leagueSettingsSchema }),
    competitionFields.extend({ type: z.literal('cup'), settings: cupSettingsSchema }),
]);

// winnerName: leer, solange das Finale nicht entschieden ist
export const competitionListSchema = z.array(competitionSchema.and(z.object({ winnerName: z.string().nullable() })));

export const competitionDetailSchema = z.object({
    competition: competitionSchema,
    teams: z.array(teamSchema),
    stages: z.array(stageSchema),
});

export type Competition = z.infer<typeof competitionSchema>;
export type CompetitionDetail = z.infer<typeof competitionDetailSchema>;

// ─── Verwalten ───

const nameSchema = z.string().trim().min(1).max(80);
export const teamInputSchema = z.object({
    name: nameSchema,
    shortName: z.string().trim().max(20).nullish(),
    players: z.array(nameSchema).min(1).max(4),
    withdrawn: z.boolean().optional(),
});

// Nur fuer Turniere
const tournamentFields = {
    startsAt: dateTimeSchema.nullish(),
    locationId: z.uuid().nullish(),
    isNext: z.boolean().optional(),
    isRegistrationOpen: z.boolean().optional(),
    info: z.string().trim().max(3000).nullish(),
};
const createFields = z.object({
    name: nameSchema,
    isRanked: z.boolean().optional(),
    teamIds: z.array(z.uuid()).max(200).optional(),     // Teams uebernehmen, z.B. aus der letzten Saison
});
const seasonSchema = z.string().regex(/^\d{4}-\d{2}$/);

export const competitionCreateSchema = z.discriminatedUnion('type', [
    createFields.extend({ ...tournamentFields, type: z.literal('tournament'), settings: tournamentSettingsSchema }),
    createFields.extend({ type: z.literal('league'), season: seasonSchema, division: z.number().int().min(1).max(9), settings: leagueSettingsSchema }),
    createFields.extend({ type: z.literal('cup'), season: seasonSchema }),
]);

export const competitionUpdateSchema = z.object({
    ...tournamentFields,
    name: nameSchema.optional(),
    isRanked: z.boolean().optional(),
    settings: z.union([tournamentSettingsSchema, leagueSettingsSchema]).optional(),
});

// Gruppen auslosen: legt den ganzen Spielplan samt K.o.-Runde neu an
export const groupsInputSchema = z.object({
    groups: z.array(z.array(z.uuid()).min(2)).min(1).max(26),
    advancingTeamsPerGroup: z.number().int().min(1).max(16),
});

export const cupRoundInputSchema = z.object({
    pairings: z.array(z.tuple([z.uuid(), z.uuid()])),
    byes: z.array(z.uuid()),
});

export const matchupInputSchema = z.object({ team1Id: z.uuid().nullable(), team2Id: z.uuid().nullable() });

export type TeamInput = z.infer<typeof teamInputSchema>;
export type CompetitionCreate = z.infer<typeof competitionCreateSchema>;
export type CompetitionUpdate = z.infer<typeof competitionUpdateSchema>;
export type GroupsInput = z.infer<typeof groupsInputSchema>;
export type CupRoundInput = z.infer<typeof cupRoundInputSchema>;
export type MatchupInput = z.infer<typeof matchupInputSchema>;
