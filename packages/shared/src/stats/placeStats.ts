import { getWinner, type StatGame } from "./statGame";

export type PlaceTally = Map<string, { games: number; wins: number }>;

export const addToPlaceTally = (tally: PlaceTally, game: StatGame) => {
  const winner = getWinner(game);
  game.sides.forEach((side, index) =>
    side.players.forEach(({ id }) => {
      if (!id) return;
      const entry = tally.get(id) ?? { games: 0, wins: 0 };
      tally.set(id, {
        games: entry.games + 1,
        wins: entry.wins + (winner === index ? 1 : 0),
      });
    }),
  );
};

// Mindestens ein Zehntel der Spiele am Ort. Nie weniger als 3, damit ein einzelner Sieg nicht reicht,
// und nie mehr als 20, sonst kaemen im Stammhaus nur die Stammspieler in die Liste
export const getPlaceMinGames = (gameCount: number) =>
  Math.min(20, Math.max(3, Math.ceil(gameCount / 10)));

// Beste Siegquote am Ort zuerst. Gleicher Rang nur bei genau gleicher Bilanz
export const getPlaceRanking = (tally: PlaceTally, gameCount: number) => {
  const minGames = getPlaceMinGames(gameCount);
  const rows = [...tally]
    .flatMap(([playerId, entry]) =>
      entry.wins && entry.games >= minGames ? [{ playerId, ...entry }] : [],
    )
    .sort((a, b) => b.wins / b.games - a.wins / a.games || b.wins - a.wins);
  return rows.map((row) => ({
    ...row,
    rank:
      1 +
      rows.findIndex(
        ({ games, wins }) => games === row.games && wins === row.wins,
      ),
  }));
};
