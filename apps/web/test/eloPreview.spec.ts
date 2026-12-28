import { describe, expect, it } from "vitest";
import {
  getEloPreview,
  type EntrySide,
} from "../../../packages/ui/app/utils/gameEntry";

const side = (...players: [string, number | null][]): EntrySide => ({
  teamId: null,
  score: null,
  players: players.map(([name, score]) => ({ name, score })),
});
const players = [
  { name: "Anna Alt", elo: { rating: 1200, games: 50 } },
  { name: "Ben Bunt", elo: null },
];

describe("Elo-Vorschau", () => {
  it("rechnet mit dem jetzigen Stand, Neue starten bei 1000", () => {
    const [anna, neu] = getEloPreview(
      [side(["anna  alt", 10]), side(["Neu Ling", 5])],
      [10, 5],
      true,
      players,
    );
    expect(anna).toMatchObject({ name: "Anna Alt", before: 1200 });
    expect(neu).toMatchObject({ name: "Neu Ling", before: 1000 });
    expect(anna!.delta).toBeGreaterThan(0);
    expect(neu!.delta).toBeLessThan(0);
  });
  it("bleibt leer ohne Sieger, ohne Namen und bei doppelten Namen", () => {
    const get = (a: string, b: string, totals: (number | null)[]) =>
      getEloPreview([side([a, 10]), side([b, 5])], totals, true, players);
    expect(get("Anna Alt", "Ben Bunt", [10, null])).toEqual([]);
    expect(get("Anna Alt", "Ben Bunt", [10, 10])).toEqual([]);
    expect(get("Anna Alt", "", [10, 5])).toEqual([]);
    expect(get("Anna Alt", "anna alt", [10, 5])).toEqual([]);
  });
});
