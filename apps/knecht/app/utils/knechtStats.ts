import {
  getFinalPlayerPoints,
  getGameEvents,
  getThrowStats,
  type KnechtState,
  type TeamIndex,
  type ThrowStats,
} from "@bipo/shared";
import {
  getPlayerName,
  type KnechtMatch,
} from "../../../../packages/ui/app/utils/knechtMatch";

export type KnechtPlayerStats = ThrowStats & {
  side: TeamIndex;
  position: number;
  name: string;
  points: number;
};

// Wurfstatistik des laufenden Spiels, ein Eintrag je Spieler
export const getKnechtStats = (
  match: KnechtMatch,
  state: KnechtState,
): KnechtPlayerStats[] => {
  const points = getFinalPlayerPoints(state);
  const stats = getThrowStats(getGameEvents(state), match);
  return ([0, 1] as const).flatMap((side) =>
    stats[side]!.map((entry, position) => ({
      ...entry,
      side,
      position,
      name: getPlayerName(match, side, position),
      points: points[side]?.[position] ?? 0,
    })),
  );
};
