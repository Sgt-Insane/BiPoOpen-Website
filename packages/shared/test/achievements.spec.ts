import { describe, expect, it } from "vitest";
import {
  findFormation,
  FORMATIONS,
  getBadges,
  getCupHistory,
  getPlayerThrows,
  getRecords,
  getRecordStanding,
  getThrowStats,
  getVisibleBadges,
  type GameEvent,
  type StatGame,
} from "../src";

const START = Date.UTC(2026, 0, 10, 18);
const HOUR = 60 * 60 * 1000;
let nextId = 0;
type Side = Record<string, number>;
const game = (
  sides: [Side, Side],
  extra: Partial<StatGame> = {},
): StatGame => ({
  id: `g${nextId++}`,
  kind: "open",
  competitionId: null,
  stageId: null,
  matchupId: null,
  locationId: null,
  time: START + nextId * HOUR,
  durationMinutes: null,
  isRanked: true,
  hasScores: true,
  hasPlayerHits: true,
  sides: sides.map((side) => ({
    teamId: null,
    score: Object.values(side).reduce((sum, hits) => sum + hits, 0),
    players: Object.entries(side).map(([id, hits]) => ({ id, hits })),
  })) as StatGame["sides"],
  ...extra,
});
const event = (
  type: GameEvent["type"],
  side: 0 | 1,
  data: object = {},
  position: number | null = 0,
) => ({ type, side, position, data, time: null }) as GameEvent;
const hit = (side: 0 | 1, cupIndex: number, position = 0) =>
  event("hit", side, { cupIndex }, position);

describe("Becherverlauf", () => {
  it("erkennt Formationen, auch gespiegelt, und nur eindeutige", () => {
    expect(findFormation([1, 2])?.name).toBe("Twin Towers");
    expect(findFormation([6, 8, 9])?.name).toBe("Mauerfall");
    expect(findFormation([6, 7, 9])?.name).toBe("Mauerfall");
    expect(findFormation([0])).toBeNull();
    expect(
      new Set(FORMATIONS.map(({ cups }) => [...cups].sort().join())).size,
    ).toBe(FORMATIONS.length);
  });

  it("stellt die Becher beim Re-Rack neu auf, der Re-Rack selbst ist keine Stellung", () => {
    const events = [
      ...[4, 5, 6, 7, 8, 9].map((cup) => hit(0, cup)),
      event("reRack", 0, {}, null),
      hit(0, 4),
    ];
    const { racks, formations } = getCupHistory(events)!;
    expect(racks[1].map(({ standing }) => standing.length)).toEqual([10, 4]);
    expect([...racks[1][1]!.falls.keys()]).toEqual([4]);
    expect(formations.map(({ formation }) => formation.name)).not.toContain(
      "Merkel-Raute",
    );
  });

  it("zeigt den letzten Becher an seiner alten Stelle und verwirft unmoegliche Verlaeufe", () => {
    const events = [
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((cup) => hit(0, cup)),
      event("lastCup", 0, { cupIndex: 0 }),
    ];
    expect([...getCupHistory(events)!.racks[1][0]!.falls.keys()].at(-1)).toBe(
      9,
    );
    expect(getCupHistory([hit(0, 3), hit(0, 3)])).toBeNull();
  });
});

describe("Wuerfe", () => {
  const double = game([
    { anna: 3, ben: 1 },
    { cem: 0, dana: 0 },
  ]);

  it("zaehlt Serien, Bomben und den Airball beim Trickshot nicht", () => {
    const [[anna, ben], [cem]] = getThrowStats(
      [
        hit(0, 1),
        hit(0, 2),
        event("miss", 0),
        event("trickshot", 0, { catcherIndex: 1 }),
        event("airball", 0, {}, 1),
        event("airball", 1),
        event("trickshot", 0, { catcherIndex: 1 }),
        hit(0, 3, 1),
        event("bomb", 0, { cupIndex1: 3, cupIndex2: 4, bouncer: true }),
      ],
      double,
    ) as [
      ReturnType<typeof getThrowStats>[number],
      ReturnType<typeof getThrowStats>[number],
    ];
    expect(anna).toMatchObject({
      throws: 6,
      hits: 3,
      bestStreak: 2,
      bombs: 1,
      bouncers: 1,
      trickshotHits: 0,
    });
    expect(ben).toMatchObject({
      throws: 1,
      hits: 1,
      airballs: 0,
      trickshotHits: 1,
    });
    expect(cem).toMatchObject({ throws: 1, airballs: 1 });
  });

  it("fasst die Spiele eines Spielers mit Bechern und Kanten zusammen", () => {
    const events = new Map([
      [
        double.id,
        [
          hit(0, 1),
          event("miss", 0, { edge: { cup: 4, side: "vorne" } }),
          event("owncup", 0, { cups: [2] }),
          hit(0, 0, 1),
          event("miss", 0, { spot: { x: -1, y: 0 } }),
          event("miss", 1, { spot: { x: 1, y: 0 } }),
          event("airball", 0, { side: "rechts" }),
        ],
      ],
    ]);
    const throws = getPlayerThrows([double], events, "anna")!;
    expect(throws).toMatchObject({
      games: 1,
      wins: 1,
      points: 3,
      throws: 4,
      hits: 1,
      ownCups: 1,
      // Die Kante vorne an Becher 5 liegt links vom Schwerpunkt
      missFields: { "kurz-links": 2, "kurz-rechts": 0, "lang-links": 0 },
      airballSides: { links: 0, rechts: 1 },
    });
    expect(throws.cupHits).toEqual([0, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(throws.cupEdges[4]).toBe(1);
    expect(getPlayerThrows([double], new Map(), "anna")).toBeNull();
  });
});

describe("Rekorde", () => {
  const getHolders = (
    games: StatGame[],
    key: Parameters<typeof getRecordStanding>[0],
  ) =>
    getRecordStanding(key, getRecords(games, new Map()).records[key], "anna");

  it("gehoeren dem, der den Wert zuerst erreicht hat", () => {
    const games = [
      game([{ anna: 10 }, { ben: 0 }]),
      game([{ cem: 10 }, { ben: 4 }]),
    ];
    expect(getHolders(games, "most-hits-1v1")).toMatchObject({
      own: 10,
      best: 10,
      holderIds: ["anna"],
      isHolder: true,
      rank: 1,
    });
    expect(
      getHolders([...games, game([{ cem: 11 }, { ben: 4 }])], "most-hits-1v1"),
    ).toMatchObject({ holderIds: ["cem"], isHolder: false, rank: 2 });
    // Gleichstand mit dem Halter
    expect(
      getHolders([game([{ cem: 10 }, { ben: 4 }]), games[0]!], "most-hits-1v1"),
    ).toMatchObject({ holderIds: ["cem"], rank: 2 });
  });

  it("Quoten erst ab der Mindestmenge, Unentschieden beendet beide Serien", () => {
    const wins = Array.from({ length: 49 }, () =>
      game([{ anna: 10 }, { ben: 1 }]),
    );
    expect(getHolders(wins, "best-winrate")).toMatchObject({
      best: 0,
      rank: null,
      count: 49,
    });
    expect(
      getHolders([...wins, game([{ anna: 10 }, { ben: 1 }])], "best-winrate"),
    ).toMatchObject({ best: 100, isHolder: true });
    const results = [
      game([{ anna: 1 }, { ben: 10 }]),
      game([{ anna: 10 }, { ben: 10 }]),
      game([{ anna: 1 }, { ben: 10 }]),
    ];
    expect(getHolders(results, "losing-streak").own).toBe(1);
  });

  it("zaehlt Meilen nur fuer Gegner mit Namen und nicht im Turnier", () => {
    const unnamed = game([{ anna: 10 }, { ben: 3 }]);
    unnamed.sides[1].players.push({ id: null, hits: 0 });
    expect(
      getHolders(
        [
          unnamed,
          game([{ anna: 10 }, { ben: 0 }]),
          game([{ anna: 10 }, { ben: 0 }], { kind: "tournament" }),
        ],
        "miles-caused",
      ).own,
    ).toBe(1);
  });

  it("schnellster Sieg gehoert beiden Partnern und braucht den Knecht", () => {
    const fast = game(
      [
        { anna: 5, ben: 5 },
        { cem: 1, dana: 1 },
      ],
      { durationMinutes: 4.5 },
    );
    const { records } = getRecords(
      [game([{ cem: 10 }, { ben: 0 }], { durationMinutes: 1 }), fast],
      new Map([[fast.id, [hit(0, 1)]]]),
    );
    expect(records["fastest-win"]).toMatchObject({
      best: 270,
      reigns: [{ holderIds: ["anna", "ben"] }],
    });
  });

  it("bester Spieler am Ort kann den Rekord wieder verlieren", () => {
    const at = (locationId: string, winner: string, loser: string) =>
      game([{ [winner]: 10 }, { [loser]: 1 }], { locationId });
    const games = [
      at("a", "anna", "ben"),
      at("a", "anna", "ben"),
      at("a", "anna", "ben"),
    ];
    expect(getHolders(games, "best-places")).toMatchObject({
      own: 1,
      isHolder: true,
    });
    const lost = [
      ...games,
      at("a", "cem", "anna"),
      at("a", "cem", "anna"),
      at("a", "cem", "ben"),
    ];
    expect(getHolders(lost, "best-places")).toMatchObject({
      own: 0,
      holderIds: ["cem"],
      rank: null,
    });
    expect(getRecords(lost, new Map()).placeCount).toBe(1);
  });
});

describe("Abzeichen", () => {
  it("zeigt je Reihe die hoechste erreichte und die naechste Stufe", () => {
    const games = Array.from({ length: 210 }, () =>
      game([{ anna: 1 }, { ben: 0 }]),
    );
    const badges = getVisibleBadges(getBadges(games, "anna"));
    expect(badges.map(({ id, isUnlocked }) => `${id} ${isUnlocked}`)).toEqual([
      "winrate-75 true",
      "shutout true",
      "games-200 true",
      "games-300 false",
      "wins-200 true",
      "hits-500 false",
      "first-game true",
    ]);
    expect(badges.find(({ id }) => id === "games-200")).toMatchObject({
      reachedAt: games[199]!.time,
    });
    expect(badges.find(({ id }) => id === "hits-500")).toMatchObject({
      value: 210,
    });
  });

  it("zaehlt ein 10:0 nicht, wenn nur der Sieger bekannt ist", () => {
    expect(
      getBadges(
        [game([{ anna: 10 }, { ben: 0 }], { hasScores: false })],
        "anna",
      ).find(({ id }) => id === "shutout")?.isUnlocked,
    ).toBe(false);
  });
});
