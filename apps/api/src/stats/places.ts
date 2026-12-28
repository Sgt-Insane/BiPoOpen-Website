import {
  addToPlaceTally,
  getPlaceMinGames,
  getPlaceRanking,
  getPlayerSide,
  getWinner,
  type Place,
  type PlaceDetail,
  type PlaceTally,
  type PlayerPlaces,
  type StatGame,
} from "@bipo/shared";
import { ApiError } from "../errors";
import { findPlayer, getPlayer } from "./service";
import type { StatsData } from "./store";

const TOP_COUNT = 3;

const getGamesByPlace = ({ games }: StatsData) =>
  Map.groupBy(
    games.filter(({ locationId }) => locationId),
    ({ locationId }) => locationId!,
  );
const getTally = (games: StatGame[]) => {
  const tally: PlaceTally = new Map();
  for (const game of games) addToPlaceTally(tally, game);
  return tally;
};

// Ein Spielabend geht ueber Mitternacht: Der Tag beginnt um 6 Uhr
const getDayStart = (now: Date) => {
  const start = new Date(now);
  if (now.getHours() < 6) start.setDate(start.getDate() - 1);
  return start.setHours(6, 0, 0, 0);
};

// Bekannte Orte sind immer dabei, auch noch ohne Spiel. Meistgespielte zuerst
export const getPlaces = (data: StatsData, now: Date): Place[] => {
  const games = getGamesByPlace(data);
  const dayStart = getDayStart(now);
  return data.locations
    .map((location) => {
      const played = games.get(location.id) ?? [];
      return {
        ...location,
        games: played.length,
        gamesToday: played.filter(
          ({ time }) => time >= dayStart && time <= now.getTime(),
        ).length,
      };
    })
    .filter(({ isFixed, games }) => isFixed || games)
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name, "de"));
};

export const getPlaceDetail = (data: StatsData, id: string): PlaceDetail => {
  if (!data.locations.some((location) => location.id === id))
    throw new ApiError(404, "Diesen Ort gibt es nicht");
  const games = getGamesByPlace(data).get(id) ?? [];
  const tally = getTally(games);
  return {
    playerCount: tally.size,
    // In Altdaten gibt es halbe Treffer
    hits: Math.round(
      games.reduce(
        (sum, { hasScores, sides }) =>
          sum + (hasScores ? sides[0].score + sides[1].score : 0),
        0,
      ),
    ),
    minGames: getPlaceMinGames(games.length),
    best: getPlaceRanking(tally, games.length)
      .slice(0, TOP_COUNT)
      .map(({ playerId, ...entry }) => ({
        player: getPlayer(data, playerId),
        ...entry,
      })),
  };
};

export const getPlayerPlaces = (
  data: StatsData,
  slug: string,
  now: Date,
): PlayerPlaces => {
  const { id } = findPlayer(data, slug);
  const games = getGamesByPlace(data);
  return getPlaces(data, now)
    .flatMap((place) => {
      const played = games.get(place.id) ?? [];
      const own = played.filter((game) => getPlayerSide(game, id) !== null);
      if (!own.length) return [];
      const wins = own.filter(
        (game) => getWinner(game) === getPlayerSide(game, id),
      ).length;
      const losses = own.filter(
        (game) => getWinner(game) === 1 - getPlayerSide(game, id)!,
      ).length;
      const isBest = getPlaceRanking(getTally(played), played.length).some(
        ({ playerId, rank }) => playerId === id && rank === 1,
      );
      return [{ place, games: own.length, wins, losses, isBest }];
    })
    .sort((a, b) => b.games - a.games);
};
