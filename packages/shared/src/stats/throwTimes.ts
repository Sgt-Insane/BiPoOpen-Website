import type { GameEvent } from "../gameEvent";
import type { Pair } from "./statGame";

// Laenger ist kein Zug mehr (Unterbrechung ohne Pause, vergessener Ball): gilt nur noch als geschaetzt
export const MAX_HOLD_MS = 2 * 60 * 1000;

type Sum = { total: number; count: number; estimated: number };
const NOTHING: Sum = { total: 0, count: 0, estimated: 0 };

// Haltezeit in Sekunden je Seite und Platz im Team: Ball in der Hand bis zum Wurf. Nur gemessene Werte zaehlen in den
// Schnitt, geschaetzte (Spieler nicht angetippt) werden nur gezaehlt. average null: nicht gemessen.
// Aeltere Spiele haben statt der Zeiten am Wurf den Marker "Zug starten": Ab dort zaehlt die Zeit bis zum ersten Wurf,
// danach jeweils bis zum naechsten Wurf desselben Zugs
export const getThrowTimes = (events: GameEvent[]) => {
  const sums: Pair<Sum[]> = [[], []];
  let reference: { side: 0 | 1; time: Date } | null = null;
  for (const { type, side, position, data, time } of events) {
    if (type === "turnStart") reference = time && { side, time };
    // Markierungen, eigene Becher und Karten sind keine Wuerfe
    if (position === null || type === "owncup" || type === "penalty") continue;
    const entry = (sums[side][position] ??= { ...NOTHING });
    const timing = "timing" in data ? data.timing : undefined;
    if (timing) {
      reference = null;
      if (timing.hold === undefined) continue;
      if (timing.holdEstimated || timing.hold > MAX_HOLD_MS) entry.estimated++;
      else {
        entry.total += timing.hold / 1000;
        entry.count++;
      }
      continue;
    }
    if (reference?.side !== side || !time) {
      reference = null;
      continue;
    }
    entry.total +=
      Math.max(0, time.getTime() - reference.time.getTime()) / 1000;
    entry.count++;
    reference = { side, time };
  }
  return (side: 0 | 1, position: number) => {
    const { total, count, estimated } = sums[side][position] ?? NOTHING;
    return { average: count ? total / count : null, count, estimated };
  };
};
