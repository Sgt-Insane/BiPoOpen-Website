import { getAccuracy, getTurnStats } from '@/components/frontend/biPoKnecht/knechtStats';
import { CUP_COUNT, isHitTurnType } from '@/components/frontend/biPoKnecht/knechtEngine';
import { getCupChartMoments } from '@/components/shared/MatchElement/cupChart';
import { buildCupHistory } from '@/components/shared/MatchElement/cupHistory';
import { formatDuration, formatPoints, getAwards, getTeamColor, getTeamName, type KnechtAward } from '@/components/frontend/biPoKnecht/KnechtUtilFunctions';

// Daten fuer die Teilen-Sticker (transparente Bilder fuer Insta-/Snapchat-Storys) aus einem Knecht-Spiel.

export type StickerPlayer = {
    teamIndex: number;
    name: string;
    hits: number;
    throws: number;
    accuracy: number;
    points: string;
    bestStreak: number;
    bombs: number;
    award: KnechtAward | null;
    eloDelta: number | null;
    cups: number[];             // Treffer je Becher (Position 0-9, aus Sicht des Werfers)
};

export type StickerData = {
    teams: { name: string; color: string; score: string }[];
    winnerIndex: number | null;
    dateText: string;
    durationText: string;
    highlights: string[];       // das Besondere am Spiel, hoechstens drei Zeilen
    players: StickerPlayer[];
};

const sumScore = (team: Team) => team.players.reduce((sum, player) => sum + (player.score ?? 0), 0);

// Treffer je Becher: nur der Becher, in den der Ball wirklich fiel (nicht die, die bei Bombe und Bouncer zusaetzlich wegkommen)
export const getHitCups = (match: Match, teamIndex: number, playerIndex: number): number[] => {
    const cups: number[] = Array(CUP_COUNT).fill(0);
    let history: ReturnType<typeof buildCupHistory> = null;
    try { history = buildCupHistory(match); } catch { /* ohne Verlauf: Position aus dem Eintrag */ }
    (match.turns ?? []).forEach((turn, index) => {
        if (turn.teamIndex !== teamIndex || turn.playerIndex !== playerIndex || !isHitTurnType(turn.type)) return;
        let cup = (turn.data as { cupIndex1?: number } | null)?.cupIndex1;
        // Der Knecht stellt den letzten Becher an die Spitze: im Verlauf steht seine alte Stelle
        if (turn.type === 'lastCup') history?.[1 - teamIndex].phases.forEach(phase => Object.entries(phase.falls).forEach(([position, fall]) => {
            if (fall.turnIndex === index) cup = Number(position);
        }));
        if (cup !== undefined && cup >= 0 && cup < CUP_COUNT) cups[cup]++;
    });
    return cups;
};

const MAX_HIGHLIGHTS = 3;
const getHighlights = (match: Match, players: StickerPlayer[]): string[] => {
    const moments = getCupChartMoments(match);
    const count = (icon: string) => moments.filter(moment => moment.icon === icon).reduce((sum, moment) => sum + moment.count, 0);
    const bombs = players.reduce((sum, player) => sum + player.bombs, 0);
    const streak = [...players].sort((a, b) => b.bestStreak - a.bestStreak)[0];
    const trickshots = count('trickshot');
    // Mirror Match und Symmetry Match haben eigene Symbole, gehoeren hier aber zu den Formationen
    const formations = [...new Set(moments.filter(moment => ['formation', 'mirrorMatch', 'symmetryMatch'].includes(moment.icon)).map(moment => moment.title))];
    return [
        count('deathcup') && '💀  Deathcup',
        bombs && `💣  ${bombs === 1 ? 'Eine Bombe' : `${bombs} Bomben`}`,
        trickshots && `🎪  ${trickshots === 1 ? 'Trickshot' : `${trickshots} Trickshots`}`,
        count('overtime') && '⏱️  Verlängerung',
        formations.length && `✨  ${formations.slice(0, 2).join(' · ')}`,
        streak?.bestStreak >= 3 && `🔥  ${streak.name}: ${streak.bestStreak} in Folge`,
    ].filter((line): line is string => !!line).slice(0, MAX_HIGHLIGHTS);
};

// eloDeltas: Elo-Aenderung je Spielername, falls bekannt
export const buildStickerData = (match: Match, eloDeltas: Record<string, number> = {}): StickerData => {
    const turns = match.turns ?? [];
    const scores = [sumScore(match.team1), sumScore(match.team2)];
    const winnerIndex = scores[0] === scores[1] ? null : scores[0] > scores[1] ? 0 : 1;

    const points = [match.team1, match.team2].map(team => team.players.map(player => player.score ?? 0));
    const stats = getTurnStats(match, turns, points);
    const awards = getAwards(stats);
    const players = stats.map((entry, index) => ({
        teamIndex: entry.teamIndex,
        name: entry.name,
        hits: entry.hits,
        throws: entry.throws,
        accuracy: getAccuracy(entry),
        points: formatPoints(entry.points),
        bestStreak: entry.bestStreak,
        bombs: entry.bombs,
        award: awards[index] ?? null,
        eloDelta: eloDeltas[entry.name] ?? null,
        cups: getHitCups(match, entry.teamIndex, entry.playerIndex),
    }));

    return {
        teams: [0, 1].map(teamIndex => ({ name: getTeamName(match, teamIndex), color: getTeamColor(match, teamIndex), score: formatPoints(scores[teamIndex]) })),
        winnerIndex,
        dateText: match.time ? new Date(match.time).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '',
        durationText: formatDuration(match.time, match.endTime ?? turns.at(-1)?.time) ?? '',
        highlights: getHighlights(match, players),
        players,
    };
};
