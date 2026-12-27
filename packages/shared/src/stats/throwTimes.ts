import type { GameEvent } from '../gameEvent';
import type { Pair } from './statGame';

// Durchschnittliche Wurfzeit in Sekunden je Seite und Platz im Team, null = nicht gemessen.
// Gemessen wird ab "Zug starten" bis zum ersten Wurf, danach von Wurf zu Wurf. Das Baelleholen zwischen den Zuegen zaehlt so nicht
export const getThrowTimes = (events: GameEvent[]) => {
    const sums: Pair<{ total: number; count: number }[]> = [[], []];
    let reference: { side: 0 | 1; time: Date } | null = null;
    for (const { type, side, position, time } of events) {
        if (type === 'turnStart') reference = time && { side, time };
        // Markierungen, eigene Becher und Karten sind keine Wuerfe
        if (position === null || type === 'owncup' || type === 'penalty') continue;
        if (reference?.side !== side || !time) {
            reference = null;
            continue;
        }
        const entry = sums[side][position] ??= { total: 0, count: 0 };
        entry.total += Math.max(0, time.getTime() - reference.time.getTime()) / 1000;
        entry.count++;
        reference = { side, time };
    }
    return (side: 0 | 1, position: number) => {
        const entry = sums[side][position];
        return entry ? entry.total / entry.count : null;
    };
};
