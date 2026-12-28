import type { GameEvent } from "../gameEvent";
import {
  CUP_ROWS,
  OVERTIME_FORMATION,
  RE_RACK_FORMATIONS,
  type EdgeHit,
} from "../knecht/engine";
import { getEventCups, getEventScore } from "./cupHistory";
import { CUP_COUNT } from "./formations";
import type { Pair } from "./statGame";

// Wohin gehen die Fehlwuerfe? Vier Felder um den Schwerpunkt der Becher, die gerade stehen, aus Sicht des Werfers.
// Berechnet aus der gespeicherten Landestelle, kostet also keinen Klick und geht auch fuer alte Spiele.

type Point = { x: number; y: number };

export const MISS_QUADRANTS = [
  "lang-links",
  "lang-rechts",
  "kurz-links",
  "kurz-rechts",
] as const;
export type MissQuadrant = (typeof MISS_QUADRANTS)[number];
export const QUADRANT_LABELS: Record<MissQuadrant, string> = {
  "kurz-links": "kurz links",
  "kurz-rechts": "kurz rechts",
  "lang-links": "lang links",
  "lang-rechts": "lang rechts",
};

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

// Feld einer Landestelle. standing: Becher, die in dem Moment standen
export const getQuadrant = (
  spot: Point,
  standing: number[],
): MissQuadrant | null => {
  const center = getCentroid(standing);
  if (!center || !Number.isFinite(spot.x) || !Number.isFinite(spot.y))
    return null;
  return `${spot.y < center.y ? "kurz" : "lang"}-${spot.x < center.x ? "links" : "rechts"}`;
};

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

export const getMissQuadrant = (
  data: { spot?: Point; edge?: EdgeHit } | null | undefined,
  standing: number[],
): MissQuadrant | null => {
  const spot = getMissSpot(data);
  return spot && getQuadrant(spot, standing);
};

// Feld je Nullwurf eines Spiels (Stelle im Verlauf -> Feld): spielt nach, welche Becher jeweils standen.
// Leer, wenn der Verlauf nicht zusammenpasst (alte Spiele ohne Re-Rack-Eintraege): lieber nichts als falsche Felder
export const getMissQuadrants = (
  events: GameEvent[],
): Map<number, MissQuadrant> => {
  const quadrants = new Map<number, MissQuadrant>();
  const standing: Pair<Set<number>> = [
    new Set(Array(CUP_COUNT).keys()),
    new Set(Array(CUP_COUNT).keys()),
  ];
  const lastFallen: Pair<number | null> = [null, null];
  let throwingSide: number | null = null;

  for (const [index, event] of events.entries()) {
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
    if (event.position === null) continue;
    // Neuer Zug: ein einzelner Restbecher steht jetzt an der Spitze (wie im Regelwerk)
    if (type !== "owncup" && type !== "penalty" && side !== throwingSide) {
      throwingSide = side;
      if (standing[target].size === 1) standing[target] = new Set([0]);
    }
    if (type === "miss") {
      const cups = [...standing[target]];
      const last = lastFallen[target];
      // Letzter Becher schon getroffen: der zweite Ball geht nur noch auf diesen
      const quadrant = getMissQuadrant(
        event.data,
        cups.length || last === null ? cups : [last],
      );
      if (quadrant) quadrants.set(index, quadrant);
      continue;
    }
    const owner = getEventScore(event).side === 0 ? 1 : 0;
    for (const cup of getEventCups(event)) {
      // Restbecher kam schon mit dem Zugwechsel an die Spitze, ohne dass seitdem jemand geworfen hat (eigener Becher)
      if (cup === 0 && standing[owner].size === 1)
        standing[owner] = new Set([0]);
      if (!standing[owner].delete(cup)) return new Map();
      lastFallen[owner] = cup;
    }
  }
  return quadrants;
};

// Airball: links oder rechts der Mitte der stehenden Becher
export const getAirballSide = (
  spot: Point,
  standing: number[],
): "links" | "rechts" =>
  spot.x < (getCentroid(standing)?.x ?? 0) ? "links" : "rechts";
