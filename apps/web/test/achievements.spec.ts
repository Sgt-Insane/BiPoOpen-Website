import type {
  NewAchievement,
  PlayerAchievements,
  PlayerProfile,
} from "@bipo/shared";
import { describe, expect, it } from "vitest";
import {
  formatRecordValue,
  getAchievementCounts,
  getBadgeEntries,
  getNewAchievementView,
  getOwnRecordLine,
  getRecordList,
  getTitleEntries,
  type RecordStanding,
} from "../app/utils/achievements";
import { getCompareGroups } from "../app/utils/player";

const record = (
  key: RecordStanding["key"],
  extra: Partial<RecordStanding> = {},
): RecordStanding => ({
  key,
  own: 5,
  count: 0,
  best: 9,
  total: null,
  holders: [],
  isHolder: false,
  rank: 3,
  ...extra,
});
const others = { otherCount: 0, otherNames: [] };
const achievements: PlayerAchievements = {
  records: [
    record("most-games"),
    record("win-streak", { isHolder: true }),
    record("losing-streak", { isHolder: true }),
  ],
  titles: [
    { type: "league", season: "2025-26", division: 1, wonAt: 1, ...others },
  ],
  badges: [
    {
      id: "winrate-60",
      isUnlocked: false,
      value: 48,
      reachedAt: null,
      ...others,
    },
    {
      id: "games-300",
      isUnlocked: true,
      value: 372,
      reachedAt: Date.UTC(2026, 8, 26),
      ...others,
    },
    {
      id: "games-500",
      isUnlocked: false,
      value: 372,
      reachedAt: null,
      ...others,
    },
  ],
  formations: [{ name: "Donut", count: 2 }],
};

describe("Erfolge", () => {
  it("formatiert Rekorde und den eigenen Wert", () => {
    expect(formatRecordValue(record("fastest-win"), 293)).toBe("4:53 min");
    expect(formatRecordValue(record("best-places", { total: 18 }), 5)).toBe(
      "5/18",
    );
    expect(formatRecordValue(record("accuracy"), 27.966)).toBe("28 %");
    expect(getOwnRecordLine(record("most-games"))).toBe("du: 5 · Platz 3");
    expect(getOwnRecordLine(record("most-games", { own: 9 }))).toBe(
      "du: 9 · gleichauf",
    );
    expect(
      getOwnRecordLine(record("accuracy", { own: 20, count: 40, rank: null })),
    ).toBe("du: 20 % · 40/100 Würfe");
    expect(getOwnRecordLine(record("accuracy", { own: 0 }))).toBe("du: –");
  });

  it("zeigt gehaltene Rekorde zuerst und Negativ-Rekorde getrennt", () => {
    expect(getRecordList(achievements, false).map(({ key }) => key)).toEqual([
      "win-streak",
      "most-games",
    ]);
    expect(getRecordList(achievements, true)).toHaveLength(1);
    expect(getAchievementCounts(achievements)).toEqual({
      records: { unlocked: 1, total: 2 },
      badges: { unlocked: 2, total: 6 },
      formations: { unlocked: 1, total: 19 },
    });
  });

  it("beschriftet Titel und Abzeichen", () => {
    expect(
      getTitleEntries(achievements).map(
        ({ label, caption }) => `${label}: ${caption}`,
      ),
    ).toEqual([
      "BiPo League: Meister 25/26 · 1. Liga",
      "BiPo Open: Noch kein Titel",
      "All-Star Turnier: Noch kein Titel",
    ]);
    expect(getBadgeEntries(achievements, "milestone")).toMatchObject([
      { label: "Legende", caption: "300 Spiele · 26.09.26" },
      { label: "500 Spiele", caption: "372 / 500" },
    ]);
    expect(getBadgeEntries(achievements, "performance")).toMatchObject([
      { label: "Über 60 %", caption: "48 / 60 %" },
    ]);
  });
});

describe("Vergleich", () => {
  const profile = (rank: number | null, wins: number) =>
    ({
      elo: rank === null ? null : { rank, rating: 1000 + wins, peak: 1000 },
      throws: null,
      stats: {
        games: 10,
        wins,
        hits: 0,
        gamesWithHits: 0,
        bestWinStreak: 1,
        currentWinStreak: 0,
      },
    }) as unknown as PlayerProfile;

  it("beim Rang ist der kleinere Wert besser, Gruppen ohne Werte fehlen", () => {
    const groups = getCompareGroups([profile(2, 6), profile(5, 4)]);
    expect(groups.map(({ title }) => title)).toEqual([
      "Weltrangliste",
      "Alle Spiele",
    ]);
    expect(groups[0]!.rows.map(({ better }) => better)).toEqual([0, 0, null]);
    expect(
      groups[1]!.rows.find(({ label }) => label === "Siegquote"),
    ).toMatchObject({ texts: ["60 %", "40 %"], better: 0, shares: [60, 40] });
    expect(
      getCompareGroups([profile(null, 1), profile(3, 1)])[0]!.rows[1],
    ).toMatchObject({ texts: ["–", "3."], better: 1 });
  });
});

it("beschreibt, was nach einem Spiel neu ist", () => {
  const player = { id: "1", name: "Anna Alt", slug: "anna-alt", imageId: null };
  const getLine = (entry: NewAchievement) => {
    const { title, text } = getNewAchievementView(entry);
    return `${title}: ${text.join("")}`;
  };
  expect(getLine({ kind: "badge", player, id: "games-100" })).toBe(
    "Stammgast: Anna Alt hat 100 Spiele absolviert.",
  );
  expect(getLine({ kind: "badge", player, id: "winrate-60" })).toBe(
    "Über 60 %: Anna Alt hat jetzt eine Siegquote über 60 %.",
  );
  expect(getLine({ kind: "badge", player, id: "shutout" })).toBe(
    "Zu Null: Anna Alt hat zu null gewonnen.",
  );
  expect(getLine({ kind: "badge", player, id: "first-game" })).toBe(
    "Erstes Spiel: Anna Alt hat das erste Spiel absolviert. Willkommen!",
  );
  expect(
    getLine({
      kind: "record",
      player,
      key: "best-places",
      value: 5,
      total: 17,
    }),
  ).toBe(
    "Bester Spieler (an den meisten Orten): Anna Alt hält jetzt den Rekord mit 5/17.",
  );
  expect(
    getLine({
      kind: "title",
      player,
      type: "league",
      season: "2025-26",
      division: 1,
    }),
  ).toBe("BiPo League: Anna Alt ist Meister 25/26 · 1. Liga.");
});
