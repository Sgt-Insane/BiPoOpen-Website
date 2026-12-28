import {
  isNegativeRecord,
  RECORD_KEYS,
  type NewAchievement,
  type Player,
} from "@bipo/shared";
import { ApiError } from "../errors";
import { computeAchievements, getAchievements } from "./achievements";
import { getPlayer } from "./service";
import type { StatsData } from "./store";

type Achievements = ReturnType<typeof getAchievements>;
const KIND_ORDER: NewAchievement["kind"][] = ["title", "record", "badge"];

// Was ein Spieler hat, je Erfolg eine Kennung
const listOwn = (
  { titles, records, badges, placeCount }: Achievements,
  player: Player,
) =>
  new Map<string, NewAchievement>([
    ...titles
      .filter(({ playerIds }) => playerIds.includes(player.id))
      .map(({ type, season, division }): [string, NewAchievement] => [
        `${type}-${season}-${division}`,
        { kind: "title", player, type, season, division },
      ]),
    ...RECORD_KEYS.filter(
      (key) =>
        !isNegativeRecord(key) &&
        records[key].reigns.at(-1)?.holderIds.includes(player.id),
    ).map((key): [string, NewAchievement] => [
      key,
      {
        kind: "record",
        player,
        key,
        value: records[key].values.get(player.id)?.value ?? 0,
        total: key === "best-places" ? placeCount : null,
      },
    ]),
    ...(badges.get(player.id) ?? [])
      .filter(({ isUnlocked }) => isUnlocked)
      .map(({ id }): [string, NewAchievement] => [
        id,
        { kind: "badge", player, id },
      ]),
  ]);

const create = (data: StatsData, gameId: string): NewAchievement[] => {
  const game = data.games.find(({ id }) => id === gameId);
  if (!game) throw new ApiError(404, "Dieses Spiel gibt es nicht");
  if (!game.isRanked) return [];
  const after = getAchievements(data);
  const before = computeAchievements({
    ...data,
    games: data.games.filter((other) => other !== game),
  });
  const playerIds = [
    ...new Set(
      game.sides.flatMap(({ players }) =>
        players.flatMap(({ id }) => id ?? []),
      ),
    ),
  ];
  return playerIds
    .flatMap((playerId) => {
      const player = getPlayer(data, playerId);
      const known = listOwn(before, player);
      return [...listOwn(after, player)].flatMap(([key, entry]) =>
        known.has(key) ? [] : [entry],
      );
    })
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
};

// Titel, Rekorde und Abzeichen, die es ohne dieses Spiel nicht gaebe. Rechnet dafuer alles einmal ohne das Spiel aus,
// danach fragen oft mehrere Handys dasselbe
const cache = new WeakMap<StatsData, Map<string, NewAchievement[]>>();
export const getNewAchievements = (data: StatsData, gameId: string) => {
  const known = cache.get(data) ?? new Map<string, NewAchievement[]>();
  cache.set(data, known);
  const result = known.get(gameId) ?? create(data, gameId);
  known.set(gameId, result);
  return result;
};
