import { describe, it, expect } from "vitest";
import {
  addContact,
  contactPoint,
  cupAt,
  dragContact,
  getPathEdge,
  getPathSpot,
  rimContact,
  tableContact,
  type BallContact,
} from "../../../packages/ui/app/utils/knechtBallPath";
import type { RackGeometry } from "../../../packages/ui/app/utils/knechtEdges";

// Becher wie auf dem Bildschirm: Spitze (Becher 1) unten, Radius 20 px, Abstand 45,6 px
const STEP = 45.6;
const rows = [[6, 7, 8, 9], [3, 4, 5], [1, 2], [0]];
const centers: { x: number; y: number }[] = [];
rows.forEach((row, rowIndex) =>
  row.forEach((cup, position) => {
    centers[cup] = {
      x: 200 + (position - (row.length - 1) / 2) * STEP,
      y: 100 + rowIndex * STEP,
    };
  }),
);
const upright: RackGeometry = {
  centers,
  radius: 20,
  standing: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
};
// Team am anderen Tischende (180 Grad) und Schiri quer (90 Grad)
const rotated: RackGeometry = {
  ...upright,
  centers: centers.map(({ x, y }) => ({ x: 400 - x, y: 400 - y })),
};
const sideways: RackGeometry = {
  ...upright,
  centers: centers.map(({ x, y }) => ({ x: 400 - y, y: x })),
};

const rim = (cup: number, angle = 0): BallContact => ({
  kind: "rim",
  cup,
  angle,
});
const table = (x = 0, y = -1): BallContact => ({
  kind: "table",
  spot: { x, y },
});

describe("Ball unterwegs: Halten auf Becher und Tisch", () => {
  it("findet den Becher unter dem Finger samt Rand, abgeraeumte nicht", () => {
    expect(cupAt(centers[0], upright)).toBe(0);
    expect(cupAt({ x: 200, y: centers[0].y + 23 }, upright)).toBe(0);
    expect(cupAt({ x: 200, y: centers[0].y + 23 }, upright, 1)).toBeNull();
    expect(cupAt({ x: 200, y: centers[0].y + 40 }, upright)).toBeNull();
    expect(cupAt(centers[0], { ...upright, standing: [1, 2] })).toBeNull();
  });

  it("gezogener Ball rastet am Rand ein und loest sich wieder, ohne an der Grenze zu flackern", () => {
    const at = (offset: number, current: BallContact) =>
      dragContact(
        { x: centers[0].x, y: centers[0].y + offset },
        upright,
        current,
      );
    expect(at(32, table()).kind).toBe("table");
    expect(at(27, table())).toMatchObject({ kind: "rim", cup: 0, angle: 0 });
    expect(at(32, rim(0))).toMatchObject({ kind: "rim", cup: 0 });
    expect(at(36, rim(0)).kind).toBe("table");
    // Zwischen zwei Bechern: bleibt am bisherigen, bis der andere deutlich naeher ist
    const between = (share: number) =>
      dragContact(
        { x: centers[4].x + STEP * share, y: centers[4].y },
        upright,
        rim(4),
      );
    expect(between(0.52)).toMatchObject({ kind: "rim", cup: 4 });
    expect(between(0.6)).toMatchObject({ kind: "rim", cup: 5 });
    // Abgeraeumte Becher halten nichts
    expect(
      dragContact(centers[0], { ...upright, standing: [6] }, table()).kind,
    ).toBe("table");
  });

  it("klebt an der Kante des Bechers, auch wenn der Finger weit weg ist", () => {
    const contact = rimContact(
      { x: centers[4].x + 300, y: centers[4].y },
      4,
      upright,
    );
    expect(contact).toEqual({ kind: "rim", cup: 4, angle: 90 });
    const point = contactPoint(contact, upright);
    expect(point.x).toBeCloseTo(centers[4].x + 20);
    expect(point.y).toBeCloseTo(centers[4].y);
    // Genau in der Mitte: Winkel bleibt
    expect(rimContact(centers[4], 4, upright, 45).angle).toBe(45);
  });

  it.each([
    ["aufrecht", upright],
    ["gedreht", rotated],
    ["quer", sideways],
  ])("zeigt den Ball dort, wo der Finger war (%s)", (_, geometry) => {
    for (const point of [
      { x: geometry.centers[0].x + 31, y: geometry.centers[0].y - 17 },
      { x: 60, y: 90 },
    ]) {
      const shown = contactPoint(tableContact(point, geometry), geometry);
      expect(Math.hypot(shown.x - point.x, shown.y - point.y)).toBeLessThan(1);
    }
    const front = contactPoint(rim(0, 0), geometry);
    const back = geometry.centers[4];
    // vorne = vom Dreieck weg, zum Werfer
    expect(Math.hypot(front.x - back.x, front.y - back.y)).toBeCloseTo(
      2 * STEP + 20,
    );
  });

  it("jedes Halten ist eine eigene Beruehrung, auch derselbe Becher", () => {
    expect(addContact([rim(2)], rim(5, 180))).toEqual([rim(2), rim(5, 180)]);
    expect(addContact([rim(2)], rim(2, 90))).toEqual([rim(2), rim(2, 90)]);
    expect(addContact([table()], table(1, 1))).toEqual([table(), table(1, 1)]);
    expect(addContact([table()], rim(3))).toEqual([table(), rim(3)]);
  });

  it("fasst den Weg fuer den Eintrag zusammen", () => {
    expect(getPathEdge([rim(4, 90)])).toEqual({
      cup: 4,
      side: "rechts",
      angle: 90,
      contacts: [{ cup: 4, angle: 90 }],
      count: 1,
    });
    expect(getPathEdge([rim(2), rim(5, 180)])).toMatchObject({
      cup: 2,
      count: 2,
      double: true,
      second: { cup: 5, angle: 180 },
    });
    expect(getPathEdge([table()])).toBeUndefined();
    expect(getPathSpot([rim(1), table(0.5, 2)])).toEqual({ x: 0.5, y: 2 });
    expect(getPathSpot([rim(1)])).toBeUndefined();
  });
});
