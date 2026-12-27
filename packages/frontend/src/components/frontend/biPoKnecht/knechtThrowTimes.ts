import { MAX_HOLD_MS } from './knechtTurnClock';

// Haltezeit je Spieler: Ball in der Hand bis zum Wurf. Nur gemessene Werte zaehlen in den Schnitt, geschaetzte
// (Spieler nicht angetippt) werden nur gezaehlt.
// Aeltere Spiele (Knecht Pro) haben statt der Zeiten am Wurf den Marker "Zug starten" (turnStart): ab dort zaehlt die
// Zeit bis zum ersten Wurf, danach jeweils bis zum naechsten Wurf desselben Zugs.

type TimedEvent = { kind: string; afterTurnIndex: number; time?: number };

export type PlayerThrowTime = { teamIndex: number; playerIndex: number; average: number | null; count: number; estimated: number };
export type ThrowTimes = { players: PlayerThrowTime[] };

// null: in diesem Spiel wurde nichts gemessen
export const getThrowTimes = (turns: Turn[], events: TimedEvent[] = []): ThrowTimes | null => {
    const starts = events.filter(event => event.kind === 'turnStart' && event.time);
    const sums = new Map<string, { teamIndex: number; playerIndex: number; total: number; count: number; estimated: number }>();
    const entryOf = ({ teamIndex, playerIndex }: Turn) => {
        const key = `${teamIndex}-${playerIndex}`;
        const entry = sums.get(key) ?? { teamIndex, playerIndex, total: 0, count: 0, estimated: 0 };
        sums.set(key, entry);
        return entry;
    };
    const measured = (turn: Turn, seconds: number) => {
        const entry = entryOf(turn);
        entry.total += seconds;
        entry.count++;
    };
    let reference: number | null = null;
    let referenceTeam: number | null = null;

    turns.forEach((turn, turnIndex) => {
        const start = starts.filter(event => event.afterTurnIndex === turnIndex).at(-1);
        if (start) { reference = start.time!; referenceTeam = turn.teamIndex; }
        // Eigene Becher und Ellenbogen-Calls sind keine Wuerfe (koennen auch das andere Team betreffen)
        if (turn.type === 'owncup' || turn.type === 'penalty') return;
        if (turn.timing) {
            reference = null;
            const { hold, holdEstimated } = turn.timing;
            if (hold === undefined) return;
            if (holdEstimated || hold > MAX_HOLD_MS) entryOf(turn).estimated++;
            else measured(turn, hold / 1000);
            return;
        }
        // Ohne "Zug starten" vor diesem Zug (anderes Team) keine Messung
        if (reference === null || referenceTeam !== turn.teamIndex || !turn.time) {
            reference = null;
            return;
        }
        measured(turn, Math.max(0, (turn.time - reference) / 1000));
        reference = turn.time;
    });

    const players = [...sums.values()].map(({ total, ...entry }) => ({ ...entry, average: entry.count ? total / entry.count : null }));
    return players.some(entry => entry.count) ? { players } : null;
};

export const formatSeconds = (seconds: number) => seconds < 60
    ? `${seconds.toFixed(1).replace('.', ',')} s`
    : `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')} min`;
