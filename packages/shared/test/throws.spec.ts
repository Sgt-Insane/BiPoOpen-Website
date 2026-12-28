import { describe, expect, it } from "vitest";
import {
  getAwards,
  getEventScore,
  getThrowStats,
  getThrowTimes,
  type GameEvent,
  type ThrowStats,
} from "../src";

const event = (
  type: GameEvent["type"],
  side: 0 | 1,
  position: number | null = 0,
  second = 0,
  data: object = {},
) =>
  ({ type, side, position, data, time: new Date(second * 1000) }) as GameEvent;

describe("Spielverlauf", () => {
  it("gibt eigene Becher dem Gegner und zaehlt den ersten Becher einer Bombe nicht nochmal", () => {
    expect(getEventScore(event("owncup", 0, 0, 0, { cups: [1, 2] }))).toEqual({
      side: 1,
      cups: 2,
    });
    expect(
      getEventScore(
        event("bomb", 1, 0, 0, { cupIndex1: 0, cupIndex2: 1, cupIndex3: 2 }),
      ),
    ).toEqual({ side: 1, cups: 2 });
    expect(getEventScore(event("lastCup", 0))).toEqual({ side: 0, cups: 1 });
    expect(
      getEventScore(event("lastCup", 0, 0, 0, { cupIndex: 0, double: true })),
    ).toEqual({ side: 0, cups: 0 });
    expect(getEventScore(event("miss", 0, 0, 0, { cupIndex: 3 }))).toEqual({
      side: 0,
      cups: 0,
    });
  });

  it('misst Wurfzeiten nur ab "Zug starten" und ohne das Baelleholen', () => {
    const getTime = getThrowTimes([
      event("miss", 0, 0, 5),
      event("turnStart", 0, null, 10),
      event("miss", 0, 0, 14),
      event("hit", 0, 1, 20),
      event("miss", 1, 0, 60),
      event("miss", 0, 0, 90),
    ]);
    expect(getTime(0, 0)).toBe(4);
    expect(getTime(0, 1)).toBe(6);
    expect(getTime(1, 0)).toBeNull();
  });

  it("zaehlt gefangene Baelle und die laengste Durststrecke", () => {
    const [[anna, ben]] = getThrowStats(
      [
        event("miss", 0),
        event("trickshot", 0, 0, 0, { catcherIndex: 1 }),
        event("miss", 0, 1, 0, { edge: { cup: 1, side: "vorne" } }),
        event("hit", 0, 0, 0, { cupIndex: 1 }),
        event("miss", 0),
      ],
      { sides: [{ players: [1, 2] }, { players: [] }] },
    ) as [ThrowStats[]];
    expect(anna).toMatchObject({ throws: 4, hits: 1, longestDrought: 2 });
    expect(ben).toMatchObject({
      trickshotCatches: 1,
      edges: 1,
      longestDrought: 1,
    });
  });
});

describe("Titel nach dem Spiel", () => {
  const [[empty]] = getThrowStats([], { sides: [{ players: [1] }] }) as [
    [ThrowStats],
  ];
  const player = (
    values: Partial<ThrowStats & { side: number; points: number }>,
  ) => ({ ...empty, side: 0, points: 0, ...values });
  const getTitles = (...players: ReturnType<typeof player>[]) =>
    getAwards(players).map((award) => award?.title);

  it("gibt einen Titel dem Spieler, auf den er am besten passt", () => {
    const [a, b] = getTitles(
      player({ throws: 10, hits: 6, points: 6, bestStreak: 4 }),
      player({ throws: 10, hits: 6, points: 6, bestStreak: 6 }),
    );
    expect(b).toBe("Scharfschütze");
    expect(a).not.toBe("Scharfschütze");
  });
  it("gibt jedem einen, wer 0 Becher hat, ist nackt", () => {
    const titles = getTitles(
      player({
        throws: 10,
        hits: 2,
        points: 2,
        bestStreak: 2,
        longestDrought: 5,
      }),
      player({ side: 1, throws: 10, hits: 2, points: 2, longestDrought: 12 }),
    );
    expect(titles).toEqual(["Lieferdienst", "Langer Atem"]);
    expect(
      getTitles(player({ throws: 9 }), player({ side: 1, throws: 9 })),
    ).toEqual(["Nackt", "Nackt"]);
  });
});
