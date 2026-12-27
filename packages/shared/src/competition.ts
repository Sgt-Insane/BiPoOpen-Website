import { z } from 'zod';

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
