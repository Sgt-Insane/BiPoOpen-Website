import { describe, expect, it } from "vitest";
import {
  getByeCount,
  getCupRoundName,
  getGroupSchedule,
  getKoRounds,
  getKoSeeding,
  type KoSlot,
} from "../src";

const label = ({ group, place }: KoSlot) =>
  `${String.fromCharCode(65 + group)}${place + 1}`;
const seeding = (groups: number, advancing: number) =>
  getKoSeeding(groups, advancing).map(([a, b]) => `${label(a)}-${label(b)}`);

describe("K.o.-Runde", () => {
  it("setzt Gruppenerste gegen Zweite anderer Gruppen", () => {
    expect(seeding(2, 2)).toEqual(["A1-B2", "B1-A2"]);
    expect(seeding(4, 2)).toEqual(["A1-B2", "D1-C2", "C1-D2", "B1-A2"]);
    for (const groups of [2, 4, 8, 16])
      expect(
        new Set(seeding(groups, 2).flatMap((match) => match.split("-"))).size,
      ).toBe(groups * 2);
  });

  it("setzt sonst nach Staerke", () => {
    expect(seeding(1, 4)).toEqual(["A1-A4", "A2-A3"]);
    expect(seeding(4, 1)).toEqual(["A1-D1", "B1-C1"]);
    expect(seeding(1, 8)).toEqual(["A1-A8", "A4-A5", "A2-A7", "A3-A6"]);
    expect(seeding(1, 2)).toEqual(["A1-A2"]);
  });

  it("legt Runden bis zum Finale an", () => {
    expect(getKoRounds(8).map((round) => round.name)).toEqual([
      "Viertelfinale",
      "Halbfinale",
      "Spiel um Platz 3",
      "Finale",
    ]);
    expect(getKoRounds(2).map((round) => round.name)).toEqual(["Finale"]);
  });
});

describe("Spielplan", () => {
  it.each([2, 3, 4, 5, 6, 7, 9])(
    "laesst %i Teams jeder gegen jeden spielen",
    (count) => {
      const teams = Array.from({ length: count }, (_, index) => `t${index}`);
      const pairs = getGroupSchedule(teams).map((pair) =>
        [...pair].sort().join(),
      );
      expect(new Set(pairs).size).toBe((count * (count - 1)) / 2);
      expect(pairs).toHaveLength(count === 3 ? 6 : (count * (count - 1)) / 2);
    },
  );

  it("berechnet Freilose und Namen der Pokalrunden", () => {
    expect([25, 16, 3, 2].map(getByeCount)).toEqual([7, 0, 1, 0]);
    expect(
      [
        [25, 0],
        [16, 1],
        [8, 2],
        [2, 4],
      ].map(([teams, index]) => getCupRoundName(teams!, index!)),
    ).toEqual(["1. Runde", "2. Runde", "Viertelfinale", "Finale"]);
  });
});
