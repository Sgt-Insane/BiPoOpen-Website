import type { BallTouch, GameEvent } from "../gameEvent";
import {
  CUP_ROWS,
  OVERTIME_FORMATION,
  RE_RACK_FORMATIONS,
  type EdgeHit,
} from "../knecht/engine";
import { getEventCups, getEventScore } from "./cupHistory";
import { CUP_COUNT } from "./formations";
import type { ThrowSpot } from "./schemas";
import { getPlayerSide, type Pair, type StatGame } from "./statGame";
import { HIT_TYPES, type GameEvents } from "./throwStats";

// Trefferkarte: wo kommen die Baelle eines Spielers auf und welche Becher trifft er.
// Alles aus Sicht des Werfers, in Becherdurchmessern ab Becher 1 (x nach rechts, y nach hinten).

type Point = { x: number; y: number };

// Abstand der Bechermitten in Becherdurchmessern (siehe .kn-pyramid und .kn-row in KnechtRack.vue)
// Fast Rand an Rand, die Reihen liegen wie auf dem Tisch versetzt ineinander.
export const CUP_STEP = 1.03;
export const ROW_STEP = (CUP_STEP * Math.sqrt(3)) / 2;

// Lage der Becher in den Einheiten der Landestelle: Ursprung Becher 1, x nach rechts, y nach hinten
export const CUP_SPOTS: Point[] = CUP_ROWS.flatMap((row, rowIndex) =>
  row.map((_, position) => ({
    x: (position - rowIndex / 2) * CUP_STEP,
    y: rowIndex * ROW_STEP,
  })),
);

export const getCentroid = (cups: number[]): Point | null =>
  cups.length
    ? {
        x: cups.reduce((sum, cup) => sum + CUP_SPOTS[cup]!.x, 0) / cups.length,
        y: cups.reduce((sum, cup) => sum + CUP_SPOTS[cup]!.y, 0) / cups.length,
      }
    : null;

const SIDE_ANGLES: Record<EdgeHit["side"], number> = {
  vorne: 0,
  "vorne-rechts": 45,
  rechts: 90,
  "hinten-rechts": 135,
  hinten: 180,
  "hinten-links": -135,
  links: -90,
  "vorne-links": -45,
};

// Landestelle eines Nullwurfs. Nur an der Kante gewesen, ohne Landestelle: die (erste) Stelle am Becherrand
export const getMissSpot = (
  data: { spot?: Point; edge?: EdgeHit } | null | undefined,
): Point | null => {
  if (data?.spot) return data.spot;
  const edge = data?.edge;
  const cup = edge && CUP_SPOTS[edge.cup];
  if (!edge || !cup) return null;
  const radians = ((edge.angle ?? SIDE_ANGLES[edge.side] ?? 0) * Math.PI) / 180;
  return { x: cup.x + Math.sin(radians) / 2, y: cup.y - Math.cos(radians) / 2 };
};

// Welche Becher standen vor jedem Eintrag auf dem Tisch, auf den geworfen wird? Spielt das gespeicherte Spiel nach.
// null, wenn der Verlauf nicht zusammenpasst (alte Spiele ohne Re-Rack-Eintraege): lieber nichts als falsche Becher
export const getStandingBefore = (events: GameEvent[]): number[][] | null => {
  const all = Array.from({ length: CUP_COUNT }, (_, cup) => cup);
  const standing: Pair<Set<number>> = [new Set(all), new Set(all)];
  const lastFallen: Pair<number | null> = [null, null];
  const result: number[][] = [];
  let throwingSide: number | null = null;

  for (const event of events) {
    const { type, side } = event;
    const target = side === 0 ? 1 : 0;
    if (type === "overtime") {
      standing[0] = new Set(OVERTIME_FORMATION);
      standing[1] = new Set(OVERTIME_FORMATION);
    }
    if (type === "reRack")
      standing[target] = new Set(
        RE_RACK_FORMATIONS[standing[target].size] ?? standing[target],
      );
    // Neuer Zug: ein einzelner Restbecher steht jetzt an der Spitze (wie im Regelwerk)
    if (
      event.position !== null &&
      type !== "owncup" &&
      type !== "penalty" &&
      side !== throwingSide
    ) {
      throwingSide = side;
      if (standing[target].size === 1) standing[target] = new Set([0]);
    }
    // Letzter Becher schon getroffen: der zweite Ball geht nur noch auf diesen
    const cups = [...standing[target]];
    const last = lastFallen[target];
    result.push(cups.length || last === null ? cups : [last]);
    if (event.position === null || type === "miss") continue;
    const owner = getEventScore(event).side === 0 ? 1 : 0;
    for (const cup of getEventCups(event)) {
      // Restbecher kam schon mit dem Zugwechsel an die Spitze, ohne dass seitdem jemand geworfen hat (eigener Becher)
      if (cup === 0 && standing[owner].size === 1)
        standing[owner] = new Set([0]);
      if (!standing[owner].delete(cup)) return null;
      lastFallen[owner] = cup;
    }
  }
  return result;
};

// Airball: links oder rechts der Mitte der stehenden Becher
export const getAirballSide = (
  spot: Point,
  standing: number[],
): "links" | "rechts" =>
  spot.x < (getCentroid(standing)?.x ?? 0) ? "links" : "rechts";

// ─── Wuerfe eines Spielers ───
// Vor dem neuen Spielfeld standen die Becher im Knecht weiter auseinander (1,14 Durchmesser, Reihen nicht versetzt).
// Die Stellen dieser Spiele auf die heutigen Abstaende umrechnen, sonst laegen sie neben ihrem Becher
const OLD_STEP = 1.14;
const NEW_RACK_RULES = 2; // ab dieser Regelversion gelten die heutigen Abstaende
const toCurrentSpacing = ({ x, y }: Point): Point => ({
  x: (x * CUP_STEP) / OLD_STEP,
  y: (y * ROW_STEP) / OLD_STEP,
});
const round = ({ x, y }: Point): Point => ({
  x: Math.round(x * 100) / 100,
  y: Math.round(y * 100) / 100,
});

type ThrowData = {
  spot?: Point;
  bounceSpot?: Point;
  edge?: EdgeHit;
  touches?: BallTouch[];
  side?: ThrowSpot["side"];
  bouncer?: boolean;
  cupIndex?: number;
  cupIndex1?: number;
};

// Wo der Ball zuerst aufkam. Die Reihenfolge steht nur in touches, sonst gibt es nur eine Stelle
const getFirstSpot = (data: ThrowData, isOld: boolean): Point | null => {
  const first = data.touches?.[0];
  if (first && "cup" in first)
    return getMissSpot({
      edge: { cup: first.cup, side: "vorne", angle: first.angle },
    });
  const table = first ?? data.spot ?? data.bounceSpot;
  if (table) return isOld ? toCurrentSpacing(table) : table;
  return getMissSpot(data);
};

const getThrowSpot = (
  event: GameEvent,
  standing: number[] | null,
  isOld: boolean,
): Omit<ThrowSpot, "game"> | null => {
  // Welche Angaben ein Wurf hat, haengt von seiner Art ab
  const data = event.data as ThrowData;
  const base = { standing: standing?.length || null };
  if (HIT_TYPES.includes(event.type)) {
    // Bombe: cupIndex1 ist der gemeinsame Becher beider Baelle. Alte letzte Becher sind ohne Nummer gespeichert
    const cup = data.cupIndex ?? data.cupIndex1;
    if (cup === undefined) return null;
    const isBouncer =
      event.type === "bouncer" || !!data.bouncer || !!data.bounceSpot;
    const spot = data.bounceSpot && getFirstSpot(data, isOld);
    return {
      ...base,
      result: "hit",
      kind: isBouncer ? "bouncer" : data.edge ? "edge" : "direct",
      cup,
      ...(spot && { spot: round(spot) }),
    };
  }
  if (event.type === "miss" || event.type === "trickshot") {
    const spot = getFirstSpot(data, isOld);
    const aim = standing && getCentroid(standing);
    return (
      spot && {
        ...base,
        result: "miss",
        kind: data.edge ? "edge" : "direct",
        spot: round(spot),
        ...(aim && { aim: round(aim) }),
      }
    );
  }
  return event.type === "airball"
    ? {
        ...base,
        result: "airball",
        kind: "direct",
        ...(data.side && { side: data.side }),
      }
    : null;
};

// Alle Wuerfe eines Spielers, neuestes Spiel zuerst
export const getThrowMap = (
  games: StatGame[],
  events: GameEvents,
  playerId: string,
): ThrowSpot[] =>
  games
    .toReversed()
    .flatMap((game) => {
      const gameEvents = events.get(game.id);
      const side =
        game.isRanked && gameEvents ? getPlayerSide(game, playerId) : null;
      if (side === null || !gameEvents) return [];
      const position = game.sides[side].players.findIndex(
        ({ id }) => id === playerId,
      );
      const standing = getStandingBefore(gameEvents);
      const spots = gameEvents.flatMap((event, index) => {
        if (event.side !== side || event.position !== position) return [];
        const spot = getThrowSpot(
          event,
          standing?.[index] ?? null,
          (game.knechtRules ?? 1) < NEW_RACK_RULES,
        );
        return spot ? [spot] : [];
      });
      return spots.length ? [spots] : [];
    })
    .flatMap((spots, game) => spots.map((spot) => ({ ...spot, game })));
