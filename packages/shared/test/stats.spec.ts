import { describe, expect, it } from "vitest";
import {
  computeElo,
  ELO_EXAMPLE_HITS,
  ELO_EXAMPLE_ROWS,
  ELO_MIN_GAMES,
  getEloDeltas,
  getEloMarginFactor,
  getEloRanking,
  getPlayerStats,
  getStandings,
  getTable,
  type CompetitionDetail,
  type Pair,
  type StatGame,
} from "../src";

const DAY = 24 * 60 * 60 * 1000;
let nextId = 0;
type Side = Record<string, number>; // Spieler -> Treffer
const game = (sides: Pair<Side>, extra: Partial<StatGame> = {}): StatGame => ({
  id: `g${nextId++}`,
  kind: "open",
  competitionId: null,
  stageId: null,
  matchupId: null,
  locationId: null,
  time: nextId * 60_000,
  durationMinutes: null,
  isRanked: true,
  hasScores: true,
  hasPlayerHits: true,
  sides: sides.map((side) => ({
    teamId: null,
    score: Object.values(side).reduce((sum, hits) => sum + hits, 0),
    players: Object.entries(side).map(([id, hits]) => ({
      id: id || null,
      hits,
    })),
  })) as StatGame["sides"],
  ...extra,
});
const teamGame = (
  team1: string,
  score1: number,
  team2: string,
  score2: number,
  extra: Partial<StatGame> = {},
) => {
  const result = game([{ [`p${team1}`]: score1 }, { [`p${team2}`]: score2 }], {
    kind: "league",
    ...extra,
  });
  result.sides[0].teamId = team1;
  result.sides[1].teamId = team2;
  return result;
};
const established = (rating = 1000) => ({ rating, games: ELO_MIN_GAMES });

describe("Elo-Formel", () => {
  it("gewichtet die Becher-Differenz, Verlaengerung zaehlt wie ein knapper Sieg", () => {
    expect(getEloMarginFactor(10, 9)).toBeCloseTo(0.8);
    expect(getEloMarginFactor(10, 0)).toBeCloseTo(2);
    expect(getEloMarginFactor(13, 12)).toBeLessThan(getEloMarginFactor(10, 9));
  });

  it("rechnet die Beispiele der Erklaerung mit Favoriten-Korrektur", () => {
    expect(ELO_EXAMPLE_ROWS.map((row) => row.points)).toEqual([
      [2, 4, 5],
      [4, 6, 9],
      [6, 9, 14],
      [8, 13, 20],
      [11, 18, 27],
      [13, 22, 33],
      [16, 26, 39],
    ]);
    expect(ELO_EXAMPLE_HITS.factors.map((factor) => factor.toFixed(2))).toEqual(
      ["1.20", "0.80"],
    );
  });

  it("Einzel: Gewinner bekommt, was der Verlierer abgibt, Neulinge das Doppelte", () => {
    expect(
      getEloDeltas([[established()], [established()]], {
        winner: 0,
        scores: [10, 9],
      }),
    ).toEqual([[8], [-8]]);
    expect(
      getEloDeltas([[established()], [established()]], {
        winner: 1,
        scores: [0, 10],
      }),
    ).toEqual([[-20], [20]]);
    expect(
      getEloDeltas([[established()], [established()]], { winner: 0 }),
    ).toEqual([[10], [-10]]);
    expect(
      getEloDeltas([[{ rating: 1000, games: 0 }], [established()]], {
        winner: 0,
        scores: [10, 9],
      }),
    ).toEqual([[16], [-8]]);
  });

  it("Doppel: Punkte nach Treffern verteilt, Partner teilen sich das Neulings-K", () => {
    const sides: Pair<ReturnType<typeof established>[]> = [
      [established(), established()],
      [{ rating: 1000, games: 0 }, established()],
    ];
    expect(getEloDeltas(sides, { winner: 0, scores: [10, 8] })).toEqual([
      [9, 9],
      [-14, -14],
    ]);
    expect(
      getEloDeltas(sides, {
        winner: 0,
        scores: [10, 8],
        hits: [
          [7, 3],
          [5, 3],
        ],
      }),
    ).toEqual([
      [11, 7],
      [-12, -16],
    ]);
  });
});

describe("Elo-Verlauf", () => {
  it("wertet Unentschieden, Spiele ohne Gegner und nicht gewertete Turniere nicht", () => {
    const games = [
      game([{ a: 5 }, { b: 5 }]),
      game([{ a: 10 }, { "": 5 }]),
      game([{ a: 10, b: 0 }, { b: 5 }]),
      game([{ a: 10 }, { b: 5 }], { isRanked: false }),
    ];
    expect(computeElo(games, "players").size).toBe(0);
  });

  it("fuehrt Paare unabhaengig von der Reihenfolge als ein Team", () => {
    const elo = computeElo(
      [
        game([
          { b: 5, a: 5 },
          { c: 4, d: 4 },
        ]),
        game([{ a: 5, b: 5 }, { c: 1 }]),
        game([
          { d: 2, c: 2 },
          { a: 5, b: 5 },
        ]),
      ],
      "teams",
    );
    expect([...elo].map(([key, entry]) => [key, entry.points.length])).toEqual([
      ["a|b", 2],
      ["c|d", 2],
    ]);
  });

  it("listet erst ab der Mindestzahl, trennt Inaktive und vergleicht mit dem Stand von vor 30 Tagen", () => {
    const now = 1000 * DAY;
    const series = (
      winner: string,
      loser: string,
      daysAgo: number,
      count: number,
    ) =>
      Array.from({ length: count }, (_, index) =>
        game([{ [winner]: 10 }, { [loser]: 5 }], {
          time: now - daysAgo * DAY + index,
        }),
      );
    const games = [
      ...series("old1", "old2", 300, 20),
      ...series("a", "b", 40, 20),
      ...series("b", "a", 5, 40),
      ...series("new", "a", 1, 19),
    ];
    const { active, inactive } = getEloRanking(
      computeElo(games, "players"),
      now,
      (ids) => ids.join(),
    );
    expect(
      active.map(({ playerIds, rank, trend }) => [playerIds[0], rank, trend]),
    ).toEqual([
      ["b", 1, 1],
      ["a", 2, -1],
    ]);
    expect(inactive.map((entry) => [entry.playerIds[0], entry.rank])).toEqual([
      ["old1", null],
      ["old2", null],
    ]);
    expect(active[0]!.recent).toHaveLength(4);
  });
});

describe("Spielerstatistik", () => {
  const options = { now: 100 * DAY, period: "all", format: "all" } as const;

  it("zaehlt Unentschieden weder als Sieg noch als Niederlage und beendet damit Serien", () => {
    const games = [
      game([{ a: 10 }, { b: 1 }]),
      game([{ b: 1 }, { a: 10 }]),
      game([{ b: 5 }, { a: 5 }]),
      game([{ a: 10 }, { b: 9 }]),
    ];
    expect(getPlayerStats(games, "a", options)).toMatchObject({
      games: 4,
      wins: 3,
      losses: 0,
      currentWinStreak: 1,
      bestWinStreak: 2,
      recentForm: ["W", "D", "W", "W"],
    });
    expect(getPlayerStats(games, "b", options)).toMatchObject({
      wins: 0,
      losses: 3,
      longestLosingStreak: 2,
    });
  });

  it("nimmt Treffer nur aus Spielen, in denen sie erfasst wurden", () => {
    const games = [
      game([
        { a: 6, b: 4 },
        { c: 1, d: 1 },
      ]),
      game(
        [
          { a: 0, b: 0 },
          { c: 0, d: 0 },
        ],
        { kind: "tournament", hasPlayerHits: false },
      ),
    ];
    expect(getPlayerStats(games, "a", options)).toMatchObject({
      games: 2,
      hits: 6,
      gamesWithHits: 1,
    });
  });

  it("filtert nach Zeitraum und Format und fasst Gegner als Gruppe zusammen", () => {
    const games = [
      game([
        { a: 5, b: 5 },
        { d: 1, c: 1 },
      ]),
      game([
        { c: 1, d: 1 },
        { b: 5, a: 5 },
      ]),
      game([{ a: 10 }, { c: 1 }], { time: 99 * DAY }),
    ];
    const stats = getPlayerStats(games, "a", { ...options, format: "2v2" });
    expect(stats.opponents).toEqual([
      { playerIds: ["c", "d"], games: 2, wins: 2, losses: 0 },
    ]);
    expect(stats.partners).toEqual([
      { playerId: "b", games: 2, wins: 2, losses: 0 },
    ]);
    expect(getPlayerStats(games, "a", { ...options, period: "1m" }).games).toBe(
      1,
    );
  });

  it("rechnet Uhrzeiten in deutscher Zeit", () => {
    const games = [
      game([{ a: 10 }, { b: 1 }], { time: Date.UTC(2026, 0, 1, 22, 30) }),
      game([{ a: 10 }, { b: 1 }], { time: Date.UTC(2026, 6, 1, 22, 30) }),
    ];
    expect(
      getPlayerStats(games, "a", {
        ...options,
        now: Date.UTC(2027, 0, 1),
      }).timeOfDay.map(({ fromHour }) => fromHour),
    ).toEqual([0, 22]);
  });
});

describe("Tabellen", () => {
  it("sortiert nach Siegen, Differenz und Treffern, gleiche Werte teilen den Platz", () => {
    const games = [
      teamGame("A", 10, "B", 5),
      teamGame("B", 10, "A", 5),
      teamGame("C", 10, "D", 9),
      teamGame("E", 10, "D", 9),
    ];
    expect(
      getTable(["A", "B", "C", "D", "E", "X"], games, {
        withdrawnIds: ["X"],
      }).map((row) => [row.teamId, row.place]),
    ).toEqual([
      ["C", 1],
      ["E", 1],
      ["A", 3],
      ["B", 3],
      ["D", 5],
      ["X", 6],
    ]);
  });

  it("nutzt in Gruppen den direkten Vergleich vor den Treffern", () => {
    // A und B: gleiche Siege und Differenz, B hat mehr Treffer, A hat das Duell gewonnen
    const games = [
      teamGame("A", 10, "B", 9),
      teamGame("C", 10, "A", 9),
      teamGame("B", 11, "C", 10),
    ];
    const [first] = getTable(["B", "A"], games, { useDirectComparison: true });
    expect(first!.teamId).toBe("A");
    expect(getTable(["A", "B"], games)[0]!.teamId).toBe("B");
  });

  it("stellt den Endstand der Liga erst nach dem Finale auf", () => {
    const team = (id: string) => ({
      id,
      name: id,
      shortName: null,
      logoId: null,
      withdrawn: false,
      players: [],
    });
    const stage = (
      id: string,
      name: string,
      type: "season" | "final_four",
      matchups: [string, string][] = [],
    ) => ({
      id,
      name,
      type,
      bestOf: 3,
      teamIds: [],
      matchups: matchups.map(([team1Id, team2Id], index) => ({
        id: `${id}${index}`,
        team1Id,
        team2Id,
        isBye: false,
      })),
    });
    const detail = {
      competition: {} as CompetitionDetail["competition"],
      teams: ["A", "B", "C", "D", "E"].map(team),
      stages: [
        stage("s", "Hauptrunde", "season"),
        stage("h", "Halbfinale", "final_four", [
          ["E", "B"],
          ["D", "C"],
        ]),
        stage("f", "Finale", "final_four", [["B", "C"]]),
      ],
    };
    const wins = (
      stageId: string,
      matchupId: string,
      winner: string,
      loser: string,
      count: number,
    ) =>
      Array.from({ length: count }, () =>
        teamGame(loser, 5, winner, 10, { stageId, matchupId }),
      );
    const games = [
      ...["ED", "ED", "DC", "EC", "CB", "BA"].map((pair) =>
        teamGame(pair[0]!, 10, pair[1]!, 5, { stageId: "s" }),
      ),
      ...wins("h", "h0", "B", "E", 2),
      ...wins("h", "h1", "C", "D", 2),
      ...wins("f", "f0", "C", "B", 1),
    ];
    expect(getStandings(detail, games).ranking).toEqual([]);
    const finished = getStandings(detail, [
      ...games,
      ...wins("f", "f0", "C", "B", 1),
    ]);
    expect(finished.ranking).toEqual(["C", "B", "E", "D", "A"]);
    expect(
      finished.matchups.find(({ matchupId }) => matchupId === "f0"),
    ).toEqual({ matchupId: "f0", wins: [0, 2], winnerTeamId: "C" });
  });
});
