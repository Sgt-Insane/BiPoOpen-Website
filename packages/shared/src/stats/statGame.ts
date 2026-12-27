import type { CompetitionType } from '../competition';

// Ein Spiel, reduziert auf das, was Statistik, Tabellen und Elo brauchen.
// Alle Funktionen in diesem Ordner erwarten die Spiele in zeitlicher Reihenfolge.
export type StatPlayer = { id: string | null; hits: number };   // id leer: Name wurde nicht eingetragen
export type StatSide = { teamId: string | null; score: number; players: StatPlayer[] };
export type Pair<T> = [T, T];

export type StatGame = {
    id: string;
    kind: 'open' | CompetitionType;
    competitionId: string | null;
    stageId: string | null;
    matchupId: string | null;
    locationId: string | null;
    time: number;                   // Turnierspiele ohne Uhrzeit: Beginn des Turniers
    durationMinutes: number | null;
    isRanked: boolean;              // zaehlt fuer Profile, Elo und Rekorde
    hasScores: boolean;             // false: nur der Sieger ist bekannt
    hasPlayerHits: boolean;         // false: Treffer je Spieler nicht erfasst
    sides: Pair<StatSide>;
};

// Seite des Siegers, null bei Unentschieden
export const getWinner = ({ sides }: { sides: Pair<{ score: number }> }): 0 | 1 | null =>
    sides[0].score === sides[1].score ? null : sides[0].score > sides[1].score ? 0 : 1;

// Seite eines Spielers, null = nicht dabei
export const getPlayerSide = ({ sides }: StatGame, playerId: string): 0 | 1 | null => {
    const index = sides.findIndex(side => side.players.some(player => player.id === playerId));
    return index < 0 ? null : index as 0 | 1;
};

// Turniere ohne Uhrzeiten beginnen um 14 Uhr deutscher Sommerzeit
export const getTournamentStart = (date: Date) => date.getTime() + 12 * 60 * 60 * 1000;
