import { getPlayerKey, normalize } from "@bipo/shared";

// Gemeinsame Rangfolge fuer alle Spielersuchen: Erst Namen mit einem Wort, das so beginnt, dann alle anderen Treffer.
// Darin die auf diesem Handy zuletzt eingetragenen (nur beim Eintragen, recentPlayers.ts), dann wer mehr Spiele hat,
// dann alphabetisch
export const rankPlayers = <T extends { name: string; gameCount: number }>(
  players: T[],
  query: string,
  recentNames: string[] = [],
): T[] => {
  const search = normalize(query);
  const recentRanks = new Map(
    recentNames.map((name, index) => [getPlayerKey(name), index]),
  );
  const getRecentRank = (name: string) =>
    recentRanks.get(getPlayerKey(name)) ?? recentRanks.size;
  const getRank = (name: string) =>
    normalize(name)
      .split(" ")
      .some((word) => word.startsWith(search))
      ? 0
      : 1;
  return players
    .filter(({ name }) => normalize(name).includes(search))
    .sort(
      (a, b) =>
        getRank(a.name) - getRank(b.name) ||
        getRecentRank(a.name) - getRecentRank(b.name) ||
        b.gameCount - a.gameCount ||
        a.name.localeCompare(b.name, "de"),
    );
};
