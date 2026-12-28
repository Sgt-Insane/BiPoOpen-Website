import { describe, expect, it } from "vitest";
import { getEloExpectation, getWinChances, type GameEvent } from "../src";

const event = (type: GameEvent["type"], side: 0 | 1, data: object = {}) =>
  ({ type, side, position: 0, data, time: null }) as GameEvent;
const hit = (side: 0 | 1, cupIndex: number) => event("hit", side, { cupIndex });

describe("Siegchance", () => {
  it("startet bei gleicher Elo bei etwa 50 %", () => {
    expect(getWinChances([], 0)[0]!.chance).toBeCloseTo(0.5, 1);
  });
  it("startet beim Favoriten nahe der Elo-Erwartung", () => {
    const expected = getEloExpectation(1400, 1200);
    const { chance } = getWinChances([], 0, expected)[0]!;
    expect(chance).toBeGreaterThan(0.6);
    expect(Math.abs(chance - expected)).toBeLessThan(0.06);
  });
  it("steigt mit eigenen Treffern und faellt mit denen des Gegners", () => {
    const points = getWinChances(
      [
        hit(0, 0),
        event("miss", 0),
        event("miss", 1),
        hit(1, 3),
        hit(0, 1),
        hit(0, 2),
      ],
      0,
    );
    expect(points).toHaveLength(7);
    expect(points[1]!.chance).toBeGreaterThan(points[0]!.chance);
    expect(points[4]!.chance).toBeLessThan(points[3]!.chance);
    expect(points.at(-1)!.chance).toBeGreaterThan(0.6);
  });
  it("beginnt in der Verlaengerung wieder bei gleichen Bechern", () => {
    const overtime = {
      type: "overtime",
      side: 0,
      position: null,
      data: {},
      time: null,
    } as GameEvent;
    const start = [
      hit(0, 0),
      hit(0, 1),
      hit(0, 2),
      hit(0, 3),
      overtime,
      event("miss", 0),
      event("miss", 1),
    ];
    expect(getWinChances(start, 0).at(-1)!.chance).toBeLessThan(
      getWinChances(start.slice(0, 4), 0).at(-1)!.chance,
    );
  });
});
