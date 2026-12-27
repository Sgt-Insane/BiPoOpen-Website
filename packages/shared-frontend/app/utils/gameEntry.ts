import type { CompetitionDetail, Game } from '@bipo/shared';

// Was die Eintragen-Maske bekommt: ein Spiel zum Bearbeiten, eine feste Paarung oder eine Ligarunde mit freier Teamwahl.
// Ohne Angaben ein neues offenes Spiel
export type GameEntry = { game?: Game; detail?: CompetitionDetail; stage?: Stage; matchup?: Matchup };

export type EntryPlayer = { name: string; score: number | null };
export type EntrySide = { teamId: string | null; score: number | null; players: EntryPlayer[] };

// Endstand einer Seite, null = noch nicht vollstaendig
export const getEntryScore = ({ score, players }: EntrySide, hasPlayerScores: boolean): number | null => {
    if (!hasPlayerScores) return score;
    return !players.length || players.some(player => player.score === null) ? null : players.reduce((sum, player) => sum + player.score!, 0);
};

// datetime-local rechnet in der Zeit des Geraets, ohne Zeitzone
export const toLocalInput = (date: Date | null) =>
    (date ? new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '');
