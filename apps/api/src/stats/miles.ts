import { getMileDebtors, type Highlights, type Miles } from "@bipo/shared";
import { getPlayer } from "./service";
import type { StatsData } from "./store";

export const getMiles = (data: StatsData): Miles => {
  const done = new Set(
    data.mileRuns.map(({ playerId, gameId }) => `${playerId} ${gameId}`),
  );
  const open = new Map<string, string[]>();
  // Neueste Spiele zuerst. Bei gleicher Zahl steht dadurch die juengste Meile vorne
  for (const game of data.games.toReversed())
    for (const playerId of getMileDebtors(
      game.kind,
      game.sides.flatMap(({ players }) => players),
    ))
      if (!done.has(`${playerId} ${game.id}`))
        open.set(playerId, [...(open.get(playerId) ?? []), game.id]);
  return {
    open: [...open]
      .sort(([, a], [, b]) => b.length - a.length)
      .map(([playerId, gameIds]) => ({
        player: getPlayer(data, playerId),
        gameIds,
      })),
    runs: data.mileRuns.map(({ id, playerId, gameId, completedAt }) => ({
      id,
      player: getPlayer(data, playerId),
      gameId,
      completedAt,
    })),
  };
};

export const getMilesHighlight = (data: StatsData): Highlights["miles"] => {
  const { open, runs } = getMiles(data);
  if (!open.length && !runs.length) return null;
  return {
    open: open.reduce((sum, { gameIds }) => sum + gameIds.length, 0),
    done: runs.length,
    top: open[0]
      ? { player: open[0].player, count: open[0].gameIds.length }
      : null,
    lastRun: runs[0]
      ? { player: runs[0].player, completedAt: runs[0].completedAt }
      : null,
  };
};
