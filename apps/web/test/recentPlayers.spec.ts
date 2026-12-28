import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rankPlayers } from "../../../packages/ui/app/utils/rankPlayers";
import {
  getRecentPlayers,
  rememberPlayers,
} from "../../../packages/ui/app/utils/recentPlayers";

const players = [
  { name: "Tom Mann", gameCount: 1 },
  { name: "Max Weg", gameCount: 200 },
  { name: "Sam Weg", gameCount: 300 },
  { name: "Jan Weg", gameCount: 100 },
];
const rank = (query: string) =>
  rankPlayers(players, query, getRecentPlayers()).map(({ name }) => name);

describe("Zuletzt eingetragene Spieler", () => {
  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stellt den zuletzt eingetragenen nach vorne, ohne doppelte Namen", () => {
    rememberPlayers(["Sam Weg", "Jan Weg"]);
    rememberPlayers(["Tom Mann", " sam weg "]);
    expect(getRecentPlayers()).toEqual(["sam weg", "Tom Mann", "Jan Weg"]);
  });

  it("sortiert die Vorschlaege danach, der Rest bleibt nach Spielen", () => {
    rememberPlayers(["Jan Weg", "Tom Mann"]);
    expect(rank("")).toEqual(["Tom Mann", "Jan Weg", "Sam Weg", "Max Weg"]);
    // Beim Tippen bleibt der Wortanfang wichtiger
    expect(rank("m")).toEqual(["Tom Mann", "Max Weg", "Sam Weg"]);
    expect(rank("weg")).toEqual(["Jan Weg", "Sam Weg", "Max Weg"]);
  });

  it("kommt mit kaputten gespeicherten Daten zurecht", () => {
    localStorage.setItem("bipo_recent_players", "{kaputt");
    expect(getRecentPlayers()).toEqual([]);
    localStorage.setItem("bipo_recent_players", '[1, "Jan Weg", null]');
    expect(getRecentPlayers()).toEqual(["Jan Weg"]);
  });
});
