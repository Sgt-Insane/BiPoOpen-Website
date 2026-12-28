import type { GameEvent } from "../gameEvent";
import { OVERTIME_FORMATION, RE_RACK_FORMATIONS } from "../knecht/engine";
import {
  CUP_COUNT,
  findFormation,
  findMatchFormation,
  type Formation,
  type MatchFormationKind,
} from "./formations";
import type { Pair } from "./statGame";

// Welcher Becher wann und von wem abgeraeumt wurde. Re-Rack und Verlaengerung stellen die Becher neu auf:
// Dann beginnt fuer diese Seite ein neuer Abschnitt.

export type CupFall = { order: number; event: GameEvent };
export type RackPhase = {
  startedBy: GameEvent | null; // Re-Rack oder Verlaengerung, null = Spielbeginn
  standing: number[]; // Becher (0-9), die zu Beginn stehen
  falls: Map<number, CupFall>; // Becher -> wann er fiel
};

// Wer bekommt die Becher dieses Eintrags? Beim eigenen Becher und bei einer Strafe der Gegner
const isAgainstOwnSide = ({ type }: GameEvent) =>
  type === "owncup" || type === "penalty";
const getOther = (side: 0 | 1): 0 | 1 => (side === 0 ? 1 : 0);

// Welche Becher ein Eintrag abraeumt
export const getEventCups = ({ type, data }: GameEvent): number[] => {
  if (type === "deathcup" || type === "owncup" || type === "penalty")
    return data.cups;
  if (type === "lastCup" && data.double) return []; // der erste Ball hat den Becher schon genommen
  const cups = Object.entries(data)
    .filter(([key]) => key.startsWith("cupIndex"))
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, cup]) => cup as number);
  // Bombe: cupIndex1 ist schon beim Wurf des ersten Balls gefallen
  return type === "bomb" ? cups.slice(1) : type === "miss" ? [] : cups;
};

// Wer die Becher eines Eintrags bekommt und wie viele. Alte letzte Becher sind ohne Nummer gespeichert
export const getEventScore = (event: GameEvent) => ({
  side: isAgainstOwnSide(event) ? getOther(event.side) : event.side,
  cups:
    event.type === "lastCup" &&
    !event.data.double &&
    event.data.cupIndex === undefined
      ? 1
      : getEventCups(event).length,
});

// racks[0]: Becher der ersten Seite. null: Der Verlauf passt nicht zusammen, z.B. alte Spiele ohne Re-Rack-Eintraege
export const getCupHistory = (events: GameEvent[]) => {
  const createPhase = (
    startedBy: GameEvent | null,
    standing: number[],
  ): RackPhase => ({ startedBy, standing, falls: new Map() });
  const all = Array.from({ length: CUP_COUNT }, (_, cup) => cup);
  const racks: Pair<RackPhase[]> = [
    [createPhase(null, all)],
    [createPhase(null, all)],
  ];
  const standing: Pair<Set<number>> = [new Set(all), new Set(all)];
  // Der Knecht stellt den letzten Becher an die Spitze (0). Angezeigt wird er an seiner alten Stelle
  const lastCups: Pair<number | null> = [null, null];
  const formations: { event: GameEvent; formation: Formation }[] = [];
  const matchFormations: { event: GameEvent; kind: MatchFormationKind }[] = [];
  const setUp = (owner: 0 | 1, event: GameEvent, cups: number[]) => {
    standing[owner] = new Set(cups);
    lastCups[owner] = null;
    racks[owner].push(createPhase(event, cups));
  };

  let order = 0;
  for (const event of events) {
    const owner = isAgainstOwnSide(event) ? event.side : getOther(event.side);
    if (event.type === "overtime") {
      setUp(0, event, OVERTIME_FORMATION);
      setUp(1, event, OVERTIME_FORMATION);
    } else if (event.type === "reRack")
      setUp(
        owner,
        event,
        RE_RACK_FORMATIONS[standing[owner].size] ?? [...standing[owner]],
      );

    const cups = getEventCups(event);
    if (!cups.length) continue;
    for (const cup of cups) {
      const position = cup === 0 ? (lastCups[owner] ?? cup) : cup;
      if (!standing[owner].delete(position)) return null;
      racks[owner].at(-1)!.falls.set(position, { order: ++order, event });
    }
    const [last] = standing[owner];
    if (standing[owner].size === 1 && last) lastCups[owner] ??= last;
    const formation = findFormation(standing[owner]);
    if (formation) formations.push({ event, formation });
    const kind = findMatchFormation(standing);
    if (kind) matchFormations.push({ event, kind });
  }
  return { racks, formations, matchFormations };
};
