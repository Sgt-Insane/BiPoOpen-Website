import { describe, expect, it } from "vitest";
import { getActivityYear, getRate } from "../app/utils/player";

const day = (date: string, games: number, wins = 0) => ({
  date: Date.parse(date),
  games,
  wins,
});

describe("Spielerprofil", () => {
  it("baut den Kalender eines Jahres", () => {
    // Der 1. Januar 2026 ist ein Donnerstag, die Zeitumstellung liegt am 29. Maerz
    const activity = getActivityYear(
      [
        day("2025-12-31", 9),
        day("2026-01-01", 1, 1),
        day("2026-03-28", 2),
        day("2026-03-29", 7, 3),
        day("2026-03-30", 1),
      ],
      2026,
      Date.parse("2026-04-01"),
    );
    expect(activity.cells.slice(0, 5)).toEqual([
      null,
      null,
      null,
      { date: Date.parse("2026-01-01"), games: 1, wins: 1, level: 1 },
      { date: Date.parse("2026-01-02"), games: 0, wins: 0, level: 0 },
    ]);
    expect(activity.cells.filter(Boolean).at(-1)!.date).toBe(
      Date.parse("2026-04-01"),
    );
    expect(activity).toMatchObject({
      weekCount: 53,
      games: 11,
      playDays: 4,
      longestStreak: 3,
      topMonth: 2,
      topMonthGames: 10,
      topWeekday: 6,
    });
    expect(activity.monthColumns.slice(0, 3)).toEqual([0, 4, 8]);
  });

  it("kennt Schaltjahre und Spieler ohne Spiele", () => {
    expect(
      getActivityYear([], 2024, Date.parse("2026-01-01")).cells.filter(Boolean),
    ).toHaveLength(366);
    expect(getRate({ games: 0, wins: 0 })).toBe(0);
  });
});
