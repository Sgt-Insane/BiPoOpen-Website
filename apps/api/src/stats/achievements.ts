import {
  getBadges,
  getPlayerSide,
  getRecords,
  getRecordStanding,
  getSideFormations,
  getStandings,
  getVisibleBadges,
  RECORD_KEYS,
  type PlayerAchievements,
} from "@bipo/shared";
import { findPlayer, getPlayer } from "./service";
import type { StatsData } from "./store";

type Title = Omit<
  PlayerAchievements["titles"][number],
  "otherCount" | "otherNames"
> & { playerIds: string[] };

const MAX_OTHER_NAMES = 5;
const BIPO_OPEN = /^weck-bipo-open-(\d{4})$/;
// Das All-Star Turnier gibt es nicht als Wettbewerb, und beim BiPo Open 2021 fehlt die K.o.-Phase
const FIXED_TITLES: {
  type: Title["type"];
  season: string;
  wonAt: number | null;
  slugs: string[];
}[] = [
  {
    type: "allstar",
    season: "2025",
    wonAt: Date.UTC(2025, 9, 17, 18),
    slugs: ["jonas-weck", "leon-rose"],
  },
  {
    type: "open",
    season: "2021",
    wonAt: null,
    slugs: ["matthias-weck", "lennard-kaffitz"],
  },
];

// Sieger der BiPo Opens, der Ligen und des All-Star Turniers
const getTitles = ({ competitions, games, players }: StatsData): Title[] => {
  const won = competitions.flatMap((detail): Title[] => {
    const { type, season, division, slug } = detail.competition;
    const year = BIPO_OPEN.exec(slug)?.[1];
    if (!year && type !== "league") return [];
    const winner = detail.teams.find(
      ({ id }) => id === getStandings(detail, games).ranking[0],
    );
    if (!winner) return [];
    const divisions = competitions.filter(
      ({ competition }) =>
        competition.type === "league" && competition.season === season,
    );
    return [
      {
        type: year ? "open" : "league",
        season: year ?? season ?? "",
        division: !year && divisions.length > 1 ? division : null,
        wonAt:
          games.findLast(
            ({ competitionId }) => competitionId === detail.competition.id,
          )?.time || null,
        playerIds: winner.players.map(({ id }) => id),
      },
    ];
  });
  const fixed = FIXED_TITLES.map(({ slugs, ...title }): Title => ({
    ...title,
    division: null,
    playerIds: [...players.values()]
      .filter(({ slug }) => slugs.includes(slug))
      .map(({ id }) => id),
  }));
  return [...won, ...fixed].sort(
    (a, b) =>
      b.season.localeCompare(a.season) || (b.wonAt ?? 0) - (a.wonAt ?? 0),
  );
};

export const computeAchievements = (data: StatsData) => {
  const badges = new Map(
    [...data.gameCounts.keys()].map((id) => [id, getBadges(data.games, id)]),
  );
  const holders = new Map<string, string[]>();
  for (const [playerId, list] of badges)
    for (const { id, isUnlocked } of list)
      if (isUnlocked) holders.set(id, [...(holders.get(id) ?? []), playerId]);
  return {
    ...getRecords(data.games, data.events),
    titles: getTitles(data),
    badges,
    holders,
  };
};

// Rechnet einmal je Datenstand ueber alle Spieler
const cache = new WeakMap<StatsData, ReturnType<typeof computeAchievements>>();
export const getAchievements = (data: StatsData) => {
  let result = cache.get(data);
  if (!result) cache.set(data, (result = computeAchievements(data)));
  return result;
};

export const getRecordHistories = (data: StatsData) =>
  getAchievements(data).records;

const getFormations = ({ games, events }: StatsData, playerId: string) => {
  const counts = new Map<string, number>();
  for (const game of games) {
    const gameEvents = events.get(game.id);
    const side =
      game.isRanked && gameEvents ? getPlayerSide(game, playerId) : null;
    if (side !== null)
      for (const name of getSideFormations(gameEvents!, side))
        counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count }));
};

export const getPlayerAchievements = (
  data: StatsData,
  slug: string,
): PlayerAchievements => {
  const { id: playerId } = findPlayer(data, slug);
  const { records, placeCount, titles, badges, holders } =
    getAchievements(data);
  const getOthers = (ids: string[]) => {
    const others = ids.filter((id) => id !== playerId);
    return {
      otherCount: others.length,
      otherNames:
        others.length > MAX_OTHER_NAMES
          ? []
          : others.map((id) => getPlayer(data, id).name).sort(),
    };
  };
  return {
    records: RECORD_KEYS.filter((key) => records[key].best > 0).map((key) => {
      const { holderIds, ...standing } = getRecordStanding(
        key,
        records[key],
        playerId,
      );
      return {
        ...standing,
        total: key === "best-places" ? placeCount : null,
        holders: holderIds.map((id) => getPlayer(data, id)),
      };
    }),
    titles: titles
      .filter(({ playerIds }) => playerIds.includes(playerId))
      .map(({ playerIds, ...title }) => ({
        ...title,
        ...getOthers(playerIds),
      })),
    badges: getVisibleBadges(badges.get(playerId) ?? []).map((badge) => ({
      ...badge,
      ...getOthers(holders.get(badge.id) ?? []),
    })),
    formations: getFormations(data, playerId),
  };
};
