import { describe, it, expect } from "vitest";
import {
  getSpot,
  type RackGeometry,
} from "../../../packages/ui/app/utils/knechtEdges";

// Spieleransicht: Werfer unten, Spitze (Becher 1) unten, Reihen nach oben. Becher 40 px, Abstand 46 px.
const rows = [[0], [1, 2], [3, 4, 5], [6, 7, 8, 9]];
const centers: { x: number; y: number }[] = [];
rows.forEach((row, rowIndex) =>
  row.forEach((cup, position) => {
    centers[cup] = {
      x: 200 + (position - (row.length - 1) / 2) * 46,
      y: 400 - rowIndex * 40,
    };
  }),
);
const geometry: RackGeometry = {
  centers,
  radius: 20,
  standing: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
};

// Gleiche Anordnung um 180 Grad gedreht (Team am anderen Tischende)
const rotated: RackGeometry = {
  ...geometry,
  centers: centers.map((c) => ({ x: 400 - c.x, y: 800 - c.y })),
};

describe("Landestelle", () => {
  it("zaehlt in Becherdurchmessern ab Becher 1, aus Sicht des Werfers", () => {
    expect(getSpot({ x: 240, y: 400 }, geometry)).toEqual({ x: 1, y: 0 });
    expect(getSpot({ x: 200, y: 360 }, geometry)).toEqual({ x: 0, y: 1 });
  });

  it("ist in der gedrehten Ansicht dieselbe", () => {
    expect(getSpot({ x: 160, y: 400 }, rotated)).toEqual({ x: 1, y: 0 });
    expect(getSpot({ x: 200, y: 440 }, rotated)).toEqual({ x: 0, y: 1 });
  });
});

describe("Kanten: mehrere Beruehrungen, Treffer ueber die Kante, rein und wieder raus", () => {
  it("jeder Tipp auf den Rand ist eine weitere Kantenberuehrung", async () => {
    const { addEdgeContact, formatEdge, getEdgeCount } =
      await import("../../../packages/ui/app/utils/knechtEdges");
    let edge: EdgeHit = { cup: 4, side: "vorne" };
    expect(formatEdge(edge)).toBe("Kante · Becher 5");
    edge = addEdgeContact(edge, { cup: 4, angle: 90 });
    expect(edge).toMatchObject({ cup: 4, side: "rechts", angle: 90, count: 1 });
    expect(edge.double).toBeUndefined();
    edge = addEdgeContact(edge, { cup: 4, angle: -90 });
    expect(formatEdge(edge)).toBe("Doppelkante · Becher 5");
    expect(edge.second).toEqual({ cup: 4, angle: -90 });
    edge = addEdgeContact(edge, { cup: 4, angle: 180 });
    expect(getEdgeCount(edge)).toBe(3);
    expect(formatEdge(edge)).toBe("3× Kante · Becher 5");
  });

  it("aeltere Eintraege (Doppelkante ohne Kontaktliste) zaehlen weiter richtig", async () => {
    const { getEdgeCount, getEdgeContacts } =
      await import("../../../packages/ui/app/utils/knechtEdges");
    const old: EdgeHit = {
      cup: 0,
      side: "vorne",
      angle: 0,
      double: true,
      second: { cup: 1, angle: 45 },
    };
    expect(getEdgeCount(old)).toBe(2);
    expect(getEdgeContacts(old)).toEqual([
      { cup: 0, angle: 0 },
      { cup: 1, angle: 45 },
    ]);
  });

  it("rein und wieder raus", async () => {
    const { formatEdge } =
      await import("../../../packages/ui/app/utils/knechtEdges");
    expect(formatEdge({ cup: 2, side: "hinten", spinOut: true })).toBe(
      "Rein und wieder raus · Becher 3",
    );
  });
});
