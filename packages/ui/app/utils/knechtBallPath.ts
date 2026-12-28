import type { BallTouch, EdgeHit } from "@bipo/shared";
import {
  EDGE_REACH,
  addEdgeContact,
  getAxes,
  getEdgeSide,
  getSpot,
  type RackGeometry,
} from "./knechtEdges";

// Ball, der noch unterwegs ist: Finger halten auf einen Becher = Kante, Finger halten auf den Tisch = Bouncer.
// Der Weg besteht aus diesen Stellen; wohin der Ball danach geht, entscheidet der naechste Tipp (siehe useBiPoKnecht).
// Rein geometrisch, ohne Vue. Gespeichert wird nie in Bildschirmpunkten, damit der Ball beim Drehen des Handys am Becher bleibt.

type Point = { x: number; y: number };

// So lange muss der Finger liegen, bis aus dem Tippen ein Halten wird (am echten Handy pruefen: zu kurz macht aus Tipps Kanten)
export const HOLD_MS = 200;
// "Wohin danach?": ohne Eingabe ist der Ball nach dieser Zeit weg (der Ring laeuft so lange ab)
export const AFTER_HOLD_MS = 2000;
// Wer im letzten Moment tippt, meint noch diesen Ball: eingetragen wird erst kurz nach dem Ende des Rings
export const AFTER_HOLD_GRACE_MS = 250;

export type RimContact = { kind: "rim"; cup: number; angle: number }; // Winkel aus Sicht des Werfers, 0 = vorne, positiv = rechts
export type TableContact = { kind: "table"; spot: Point }; // Becherdurchmesser, Ursprung Becher 1
export type BallContact = RimContact | TableContact;

const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;

// Welcher stehende Becher liegt unter dem Finger? Der Rand gehoert dazu (reach in Becherradien).
export const cupAt = (
  point: Point,
  geometry: RackGeometry,
  reach = 1.2,
  cups = geometry.standing,
): number | null => {
  let nearest: number | null = null;
  let distance = geometry.radius * Math.min(reach, EDGE_REACH);
  cups.forEach((cup) => {
    const d = Math.hypot(
      point.x - geometry.centers[cup]!.x,
      point.y - geometry.centers[cup]!.y,
    );
    if (d <= distance) {
      nearest = cup;
      distance = d;
    }
  });
  return nearest;
};

// Stelle am Rand dieses Bechers in Richtung des Fingers, egal wie weit er weg ist.
// Genau in der Mitte gibt es keine Richtung: dann bleibt der bisherige Winkel.
export const rimContact = (
  point: Point,
  cup: number,
  geometry: RackGeometry,
  fallback = 0,
): RimContact => {
  const { right, front } = getAxes(geometry);
  const offset = {
    x: point.x - geometry.centers[cup]!.x,
    y: point.y - geometry.centers[cup]!.y,
  };
  if (Math.hypot(offset.x, offset.y) < geometry.radius * 0.12)
    return { kind: "rim", cup, angle: fallback };
  return {
    kind: "rim",
    cup,
    angle:
      Math.round(
        (Math.atan2(dot(offset, right), dot(offset, front)) * 180) / Math.PI,
      ) || 0,
  };
};

export const tableContact = (
  point: Point,
  geometry: RackGeometry,
): TableContact => ({ kind: "table", spot: getSpot(point, geometry) });

// Bildschirmpunkt einer Stelle in der aktuellen Lage der Becher
export const contactPoint = (
  contact: BallContact,
  geometry: RackGeometry,
): Point => {
  const { right, front } = getAxes(geometry);
  if (contact.kind === "rim") {
    const radians = (contact.angle * Math.PI) / 180;
    const center = geometry.centers[contact.cup]!;
    return {
      x:
        center.x +
        (right.x * Math.sin(radians) + front.x * Math.cos(radians)) *
          geometry.radius,
      y:
        center.y +
        (right.y * Math.sin(radians) + front.y * Math.cos(radians)) *
          geometry.radius,
    };
  }
  const diameter = geometry.radius * 2;
  const tip = geometry.centers[0]!;
  return {
    x: tip.x + (right.x * contact.spot.x - front.x * contact.spot.y) * diameter,
    y: tip.y + (right.y * contact.spot.x - front.y * contact.spot.y) * diameter,
  };
};

// Naechste Stelle. Jedes Halten ist eine eigene Beruehrung, auch zweimal derselbe Becher oder zweimal der Tisch.
export const addContact = (
  path: BallContact[],
  contact: BallContact,
): BallContact[] => [...path, contact];

// Ganze Folge in der richtigen Reihenfolge. Nur noetig, wenn Kanten und Landestelle allein sie nicht zeigen:
// Tisch vor, zwischen oder nach Kanten oder mehrmals auf dem Tisch.
export const getPathTouches = (path: BallContact[]): BallTouch[] | undefined =>
  path.length < 2 || path.every((contact) => contact.kind === "rim")
    ? undefined
    : path.map((contact) =>
        contact.kind === "rim"
          ? { cup: contact.cup, angle: contact.angle }
          : { x: contact.spot.x, y: contact.spot.y },
      );

// Alle Kanten des Wegs als gespeicherter Eintrag
export const getPathEdge = (path: BallContact[]): EdgeHit | undefined => {
  const rims = path.filter(
    (contact): contact is RimContact => contact.kind === "rim",
  );
  if (!rims.length) return undefined;
  const first = rims[0]!;
  const rest = rims.slice(1);
  const start: EdgeHit = {
    cup: first.cup,
    side: getEdgeSide(first.angle),
    angle: first.angle,
    contacts: [{ cup: first.cup, angle: first.angle }],
    count: 1,
  };
  return rest.reduce(
    (edge, rim) => addEdgeContact(edge, { cup: rim.cup, angle: rim.angle }),
    start,
  );
};

// Erste Beruehrung mit dem Tisch (beim Treffer: Bouncer)
export const getPathSpot = (path: BallContact[]): Point | undefined =>
  path.find((contact): contact is TableContact => contact.kind === "table")
    ?.spot;
