import type { Game } from "@bipo/shared";
import { describe, expect, it, vi } from "vitest";
import * as timeline from "../app/utils/gameTimeline";
import type { Matchday } from "../app/utils/league";

// Nuxt importiert diese Funktionen von selbst
for (const [name, value] of Object.entries(timeline))
  vi.stubGlobal(name, value);
const {
  getActiveTeams,
  getCupRounds,
  getMatchdayHighlights,
  getMatchdays,
  getMatchdayTable,
  getRecentForm,
  getSeasonGameCount,
  getSeasonGames,
  getZone,
  isFirstRoundDone,
  splitByRound,
} = await import("../app/utils/league");

const toTeam = (id: string) => ({
  id,
  name: id,
  shortName: null,
  logoId: null,
  withdrawn: id === "X",
  players: [],
});
const teams = ["A", "B", "C", "D", "X"].map(toTeam);
let gameId = 0;
const game = (
  time: string,
  [team1, score1]: [string, number],
  [team2, score2]: [string, number],
  type: "season" | "final_four" = "season",
): Game => ({
  id: String(++gameId),
  matchupId: null,
  playedAt: new Date(time),
  endedAt: null,
  location: null,
  referee: null,
  cupColors: [],
  hasEvents: false,
  elo: null,
  deletedAt: null,
  competition: {
    id: "l",
    type: "league",
    name: "Liga",
    slug: "liga",
    startsAt: null,
    isRanked: true,
  },
  stage: { id: type, type, name: type },
  sides: (
    [
      [team1, score1],
      [team2, score2],
    ] as const
  ).map(([id, score]) => ({
    score,
    team: toTeam(id),
    players: [{ player: { id, name: id, slug: id, imageId: null }, score }],
  })) as Game["sides"],
});
const first = [
  game("2026-10-01T18:00", ["A", 10], ["B", 8]),
  game("2026-10-01T19:00", ["A", 10], ["C", 8]),
  game("2026-10-01T20:00", ["B", 10], ["C", 9]),
  game("2026-10-01T21:00", ["A", 10], ["D", 9]),
  game("2026-10-02T00:30", ["C", 10], ["D", 9]),
];
const second = [
  game("2026-10-08T18:00", ["D", 10], ["B", 8]),
  game("2026-10-08T19:00", ["D", 10], ["A", 3]),
  game("2026-10-08T20:00", ["D", 10], ["C", 8]),
  game("2026-10-08T21:00", ["C", 10], ["A", 8]),
  game("2026-10-08T22:00", ["B", 10], ["C", 9]),
];
const final = game("2026-11-01T18:00", ["A", 10], ["D", 9], "final_four");
const games = [...first, ...second, final].reverse();

describe("Liga", () => {
  it("trennt Hin- und Rueckrunde nach Paarung", () => {
    const [firstRound, secondRound] = splitByRound(getSeasonGames(games));
    expect([firstRound.length, secondRound.length]).toEqual([6, 4]);
    expect(isFirstRoundDone({ teams }, getSeasonGames(games))).toBe(true);
    expect(isFirstRoundDone({ teams }, first)).toBe(false);
    expect(getSeasonGameCount({ teams })).toBe(12);
    expect(getActiveTeams(teams)).toHaveLength(4);
  });

  it("zeigt die letzten 5 Spiele mit dem neuesten am Ende", () => {
    expect(getRecentForm(getSeasonGames(games), "A")).toEqual([
      "W",
      "W",
      "W",
      "L",
      "L",
    ]);
    expect(getRecentForm(first, "D")).toEqual([null, null, null, "L", "L"]);
  });

  it("teilt die Tabelle in Zonen", () => {
    const slots = {
      highlightTopSlots: 4,
      promotionSlots: 0,
      relegationSlots: 3,
    };
    expect(
      [0, 3, 4, 8, 9, 11].map((index) => getZone(index, 12, slots)),
    ).toEqual(["qualify", "qualify", null, null, "relegation", "relegation"]);
    expect(
      getZone(2, 12, {
        highlightTopSlots: 0,
        promotionSlots: 3,
        relegationSlots: 0,
      }),
    ).toBe("promotion");
  });

  it("nummeriert Spieltage, das Final 4 ist immer ein eigener Block", () => {
    expect(
      getMatchdays(games).map((entry) =>
        entry.kind === "session"
          ? [entry.games.length, entry.number, entry.isFinalFour]
          : [],
      ),
    ).toEqual([
      [1, 0, true],
      [5, 2, false],
      [5, 1, false],
    ]);
  });

  it("berechnet die Tabelle nach einem Spieltag samt Schlagzeilen", () => {
    const [, matchday2, matchday1] = getMatchdays(games) as Matchday[];
    const table1 = getMatchdayTable(
      { teams },
      getSeasonGames(games),
      matchday1!,
    );
    expect(table1.map(({ teamId, change }) => [teamId, change])).toEqual([
      ["A", null],
      ["B", null],
      ["C", null],
      ["D", null],
      ["X", null],
    ]);
    expect(getMatchdayHighlights(matchday1!, table1, teams)[0]!.text).toBe(
      "A bleibt ungeschlagen (3\u2060–\u20600)",
    );

    const table2 = getMatchdayTable(
      { teams },
      getSeasonGames(games),
      matchday2!,
    );
    expect(table2.map(({ teamId, change }) => [teamId, change])).toEqual([
      ["D", 3],
      ["A", -1],
      ["B", -1],
      ["C", -1],
      ["X", 0],
    ]);
    expect(
      getMatchdayHighlights(matchday2!, table2, teams).map(({ text }) => text),
    ).toEqual([
      "D übernimmt ungeschlagen die Tabellenführung (3\u2060–\u20600)",
      "Deklassierung: D schlägt A 10:3",
      "A geht leer aus (0\u2060–\u20602)",
    ]);
  });
});

describe("Pokal", () => {
  it("kennt alle Runden schon vor der Auslosung", () => {
    expect(getCupRounds(25)).toEqual([
      { name: "1. Runde", teamCount: 25 },
      { name: "2. Runde", teamCount: 16 },
      { name: "Viertelfinale", teamCount: 8 },
      { name: "Halbfinale", teamCount: 4 },
      { name: "Finale", teamCount: 2 },
    ]);
    expect(getCupRounds(0)).toEqual([]);
  });
});
