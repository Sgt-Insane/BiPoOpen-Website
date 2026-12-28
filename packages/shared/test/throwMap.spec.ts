import { describe, expect, it } from "vitest";
import {
  CUP_SPOTS,
  getAirballSide,
  getGameEvents,
  getMissSpot,
  getStandingBefore,
  getThrowMap,
  replay,
  ROW_STEP,
  throwSpotSchema,
  type GameEvent,
  type KnechtAction,
  type StatGame,
} from "../src";

const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const turn = (
  side: 0 | 1,
  type: GameEvent["type"],
  data: object = {},
  position: number | null = 0,
) => ({ type, side, position, data, time: null }) as GameEvent;

describe("Stehende Becher", () => {
  it("spielt nach: Treffer, Re-Rack und einzelner Becher an der Spitze", () => {
    const turns = [
      turn(0, "miss"),
      turn(1, "deathcup", { cups: [] }),
      ...[0, 1, 2, 3].map((cup) => turn(0, "hit", { cupIndex: cup })),
      turn(1, "miss"),
      turn(0, "miss"),
    ];
    const standing = getStandingBefore(turns)!;
    expect(standing).toHaveLength(turns.length);
    expect(standing[0]).toEqual(all);
    expect(standing[7]).toEqual([4, 5, 6, 7, 8, 9]);
    // Re-Rack auf 6 vorne
    expect(
      getStandingBefore([
        ...turns.slice(0, 7),
        turn(0, "reRack", {}, null),
        ...turns.slice(7),
      ])![8]!.toSorted(),
    ).toEqual([0, 1, 2, 3, 4, 5]);

    // Nur Becher 7 bleibt: im selben Zug noch hinten links, im naechsten an der Spitze
    const last = getStandingBefore([
      ...[0, 1, 2, 3, 4, 5, 7, 8, 9].map((cup) =>
        turn(0, "hit", { cupIndex: cup }),
      ),
      turn(0, "miss"),
      turn(1, "miss"),
      turn(0, "miss"),
    ])!;
    expect([last[9], last[11]]).toEqual([[6], [0]]);
  });

  it("Restbecher an der Spitze umgeworfen, bevor jemand geworfen hat: das Spiel zaehlt trotzdem", () => {
    expect(
      getStandingBefore([
        ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((cup) =>
          turn(1, "hit", { cupIndex: cup }),
        ),
        turn(0, "miss"),
        turn(0, "miss"),
        turn(0, "owncup", { cups: [0] }), // Becher 10 steht seit dem Zugwechsel an der Spitze
      ]),
    ).not.toBeNull();
  });

  it("kennt keine Becher, wenn der Verlauf nicht zusammenpasst", () => {
    expect(
      getStandingBefore([
        turn(0, "hit", { cupIndex: 0 }),
        turn(0, "hit", { cupIndex: 0 }),
      ]),
    ).toBeNull();
  });

  it("kommt auf dieselben Becher wie das Regelwerk (Bombe)", () => {
    const actions: KnechtAction[] = [
      { type: "throw", player: 0, outcome: "hit", cup: 4, time: 1 },
      {
        type: "throw",
        player: 1,
        outcome: "hit",
        cup: 4,
        extraCups: [0, 1],
        time: 2,
      },
      { type: "throw", player: 0, outcome: "miss", time: 3 },
    ];
    const { state, error } = replay(
      { playerCounts: [2, 2], startTeamIndex: 0 },
      actions,
    );
    expect(error).toBeNull();
    expect(getStandingBefore(getGameEvents(state))![2]).toEqual([
      2, 3, 5, 6, 7, 8, 9,
    ]);
  });
});

describe("Stellen", () => {
  it("nimmt ohne Landestelle die Kante", () => {
    expect(getMissSpot({ edge: { cup: 0, side: "vorne" } })).toEqual({
      x: 0,
      y: -0.5,
    });
    expect(
      getMissSpot({ edge: { cup: 9, side: "vorne", angle: 90 } })!.x,
    ).toBeCloseTo(CUP_SPOTS[9]!.x + 0.5);
    expect(getMissSpot({})).toBeNull();
    expect(getMissSpot(null)).toBeNull();
  });

  it("merkt sich beim Airball links oder rechts der stehenden Becher", () => {
    expect(getAirballSide({ x: -0.2, y: 5 }, all)).toBe("links");
    expect(getAirballSide({ x: -0.2, y: 5 }, [6])).toBe("rechts");
    const { state } = replay({ playerCounts: [1, 1], startTeamIndex: 0 }, [
      { type: "throw", player: 0, outcome: "airball", side: "links", time: 1 },
    ]);
    expect(state.turns[0]!.data).toEqual({ side: "links" });
  });
});

describe("Trefferkarte", () => {
  // Spiele in zeitlicher Reihenfolge, wie in der Statistik
  const getMap = (
    gamesEvents: GameEvent[][],
    playerId = "anna",
    extra: Partial<StatGame> = { knechtRules: 2 },
  ) => {
    const games = gamesEvents.map(
      (_, index) =>
        ({
          id: `g${index}`,
          isRanked: true,
          sides: [
            {
              players: [
                { id: "anna", hits: 0 },
                { id: "cleo", hits: 0 },
              ],
            },
            { players: [{ id: "ben", hits: 0 }] },
          ],
          ...extra,
        }) as unknown as StatGame,
    );
    const map = getThrowMap(
      games,
      new Map(gamesEvents.map((events, index) => [`g${index}`, events])),
      playerId,
    );
    expect(map.map((entry) => throwSpotSchema.parse(entry))).toEqual(map);
    return map;
  };

  it("nimmt nur die Wuerfe des Spielers, das neueste Spiel zuerst", () => {
    const map = getMap([
      [turn(0, "hit", { cupIndex: 9 })],
      [turn(1, "hit", { cupIndex: 1 })],
      [
        turn(0, "hit", { cupIndex: 0 }),
        turn(0, "hit", { cupIndex: 7 }, 1),
        turn(1, "hit", { cupIndex: 2 }),
        turn(0, "hit", { cupIndex: 4 }),
      ],
    ]);
    expect(map.map(({ game, cup }) => [game, cup])).toEqual([
      [0, 0],
      [0, 4],
      [1, 9],
    ]);
    expect(getMap([[turn(0, "hit", { cupIndex: 0 })]], "ben")).toEqual([]);
    expect(
      getMap([[turn(0, "hit", { cupIndex: 0 })]], "anna", { isRanked: false }),
    ).toEqual([]);
  });

  it("zaehlt bei Bouncer und Bombe nur den getroffenen Becher", () => {
    const map = getMap([
      [
        turn(0, "bouncer", {
          cupIndex1: 3,
          cupIndex2: 9,
          bounceSpot: { x: 0.5, y: -1 },
        }),
        turn(1, "miss"),
        turn(0, "hit", { cupIndex: 5 }, 1),
        turn(0, "bomb", { cupIndex1: 5, cupIndex2: 0, cupIndex3: 1 }),
      ],
    ]);
    expect(map.map(({ cup, kind }) => [cup, kind])).toEqual([
      [3, "bouncer"],
      [5, "direct"],
    ]);
    expect(map[0]!.spot).toEqual({ x: 0.5, y: -1 });
  });

  it("nimmt beim Fehlwurf die erste Beruehrung", () => {
    const edge = { cup: 0, side: "vorne", angle: 0 };
    const spot = { x: 1, y: -1 };
    const [table, rim, onlyEdge] = getMap([
      [
        turn(0, "miss", { spot, edge, touches: [spot, { cup: 0, angle: 0 }] }),
        turn(0, "miss", { spot, edge, touches: [{ cup: 0, angle: 90 }, spot] }),
        turn(0, "miss", { edge }),
      ],
    ]);
    expect(table!.spot).toEqual(spot);
    expect(rim!.spot!.x).toBeCloseTo(0.5);
    expect(rim!.spot!.y).toBeCloseTo(0);
    expect(onlyEdge).toMatchObject({ kind: "edge", spot: { x: 0, y: -0.5 } });
  });

  it("rechnet Stellen aus alten Spielen auf die heutigen Becherabstaende um", () => {
    // Mitte von Becher 5 lag frueher zwei Reihen zu je 1,14 hinter Becher 1
    const events = [[turn(0, "miss", { spot: { x: 0, y: 2.28 } })]];
    expect(2 * ROW_STEP).toBeCloseTo(CUP_SPOTS[4]!.y);
    for (const knechtRules of [undefined, 1])
      expect(getMap(events, "anna", { knechtRules })[0]!.spot!.y).toBeCloseTo(
        CUP_SPOTS[4]!.y,
      );
    expect(getMap(events)[0]!.spot!.y).toBe(2.28);
  });

  it("zaehlt alte Spiele ohne Re-Racks mit, aber ohne Becherzahl", () => {
    const map = getMap([
      [turn(0, "hit", { cupIndex: 0 }), turn(0, "hit", { cupIndex: 0 })],
    ]);
    expect(map.map(({ cup, standing }) => [cup, standing])).toEqual([
      [0, null],
      [0, null],
    ]);
  });

  it("laesst Fehlwuerfe ohne Stelle weg, Airballs nicht", () => {
    expect(
      getMap([[turn(0, "miss"), turn(0, "airball", { side: "links" })]]),
    ).toEqual([
      {
        game: 0,
        standing: 10,
        result: "airball",
        kind: "direct",
        side: "links",
      },
    ]);
  });
});
