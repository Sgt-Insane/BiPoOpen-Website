import { normalize } from "@bipo/shared";

// Gemeinsame Rangfolge fuer alle Spielersuchen: Erst Namen mit einem Wort, das so beginnt, dann alle anderen Treffer.
// Darin wer mehr Spiele hat zuerst, dann alphabetisch
export const rankPlayers = <T extends { name: string; gameCount: number }>(
  players: T[],
  query: string,
): T[] => {
  const search = normalize(query);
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
        b.gameCount - a.gameCount ||
        a.name.localeCompare(b.name, "de"),
    );
};
