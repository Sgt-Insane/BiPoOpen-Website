import { CUP_SPOTS, type ThrowSpot } from "@bipo/shared";
import { describe, expect, it } from "vitest";
import {
  filterThrows,
  getHeatBlobs,
  getHeatOpacity,
  getHitCounts,
  getMissTendency,
  isOnMap,
  type ThrowFilter,
} from "../app/utils/throwMap";

const ALL: ThrowFilter = { games: "all", standing: "all", kind: "all" };
const createHit = (extra: Partial<ThrowSpot> = {}): ThrowSpot => ({
  game: 0,
  result: "hit",
  kind: "direct",
  standing: 10,
  cup: 0,
  ...extra,
});
const createMisses = (count: number, x: number, y: number) =>
  Array.from({ length: count }, (): ThrowSpot => ({
    game: 0,
    result: "miss",
    kind: "direct",
    standing: 10,
    spot: { x, y },
    aim: { x: 0, y: 1.8 },
  }));

describe("Filter der Trefferkarte", () => {
  it("begrenzt auf die letzten zehn Spiele", () => {
    const throws = Array.from({ length: 12 }, (_, game) =>
      createHit({ game, cup: game < 10 ? 0 : 9 }),
    );
    const counts = getHitCounts(
      filterThrows(throws, { ...ALL, games: "recent" }),
    );
    expect([counts[0], counts[9]]).toEqual([10, 0]);
  });

  it("filtert nach stehenden Bechern und Wurfart zusammen", () => {
    const throws = [
      createHit({ standing: 7 }),
      createHit({ standing: 6 }),
      createHit({ standing: 6, kind: "edge" }),
      createHit({ standing: null }),
    ];
    expect(filterThrows(throws, ALL)).toHaveLength(4);
    expect(filterThrows(throws, { ...ALL, standing: "many" })).toHaveLength(1);
    expect(filterThrows(throws, { ...ALL, standing: "some" })).toHaveLength(2);
    expect(
      filterThrows(throws, { ...ALL, standing: "some", kind: "edge" }),
    ).toHaveLength(1);
  });
});

describe("Auswertung der Trefferkarte", () => {
  it("nennt eine Tendenz erst ab 15 Stellen und nur, wenn sie deutlich ist", () => {
    expect(getMissTendency(createMisses(14, -1, -1))).toBeNull();
    expect(getMissTendency(createMisses(15, -1, -1))).toBe(
      "Fehlwürfe meist zu kurz und zu weit links",
    );
    expect(
      getMissTendency([...createMisses(10, -1, -1), ...createMisses(10, 1, 4)]),
    ).toBe("Fehlwürfe verteilen sich gleichmäßig");
  });

  it("bleibt bei vielen Wuerfen an der dichtesten Stelle gleich kraeftig", () => {
    const getTotal = (count: number) =>
      1 - (1 - getHeatOpacity(Array(count).fill({ x: 0, y: 0 }))) ** count;
    expect(getTotal(20)).toBeCloseTo(0.9);
    expect(getTotal(2000)).toBeCloseTo(0.9);
  });

  it("fasst fast gleiche Stellen zu einem Fleck zusammen", () => {
    const blobs = getHeatBlobs([
      ...Array(30).fill({ x: 0.01, y: 0 }),
      { x: 2, y: 1 },
    ]);
    expect(blobs).toHaveLength(2);
    expect(blobs[0]!.opacity).toBeGreaterThan(blobs[1]!.opacity * 5);
  });

  it("zeigt alle Becher und den Tisch davor", () => {
    expect(CUP_SPOTS.every(isOnMap)).toBe(true);
    expect(isOnMap({ x: 0, y: -1.5 })).toBe(true);
    expect(isOnMap({ x: 0, y: 4 })).toBe(false);
  });
});
