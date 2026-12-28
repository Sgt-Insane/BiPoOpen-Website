import {
  ELO_MIN_GAMES,
  getEloPeak,
  getEloRanking,
  getDuel,
  getPlayerDays,
  getPlayerName,
  getPlayerStats,
  getPlayerThrows,
  getStandings,
  getThrowMap,
  type EloMode,
  type Player,
  type PlayerProfile,
  type Ranking,
  type StatsFormat,
  toSlug,
  type StatsPeriod,
} from "@bipo/shared";
import { ApiError } from "../errors";
import type { StatsData } from "./store";

export const getPlayer = ({ players }: StatsData, id: string): Player => {
  const player = players.get(id);
  if (!player) throw new Error(`Spieler ${id} fehlt`);
  return player;
};

const createRanking = (data: StatsData, mode: EloMode, now: number) =>
  getEloRanking(mode === "teams" ? data.teamElo : data.playerElo, now, (ids) =>
    ids.map((id) => getPlayer(data, id).name).join(" & "),
  );

export const getRanking = (
  data: StatsData,
  mode: EloMode = "players",
): Ranking => {
  const { active, inactive } = createRanking(data, mode, Date.now());
  const toEntry = ({
    playerIds,
    favoritePartnerId,
    ...entry
  }: (typeof active)[number]) => ({
    ...entry,
    players: playerIds.map((id) => getPlayer(data, id)),
    favoritePartner: favoritePartnerId
      ? getPlayer(data, favoritePartnerId)
      : null,
  });
  return { active: active.map(toEntry), inactive: inactive.map(toEntry) };
};

export const getPlayerList = ({ players, playerElo, gameCounts }: StatsData) =>
  [...players.values()].map((player) => {
    const points = playerElo.get(player.id)?.points;
    return {
      ...player,
      gameCount: gameCounts.get(player.id) ?? 0,
      elo: points
        ? { rating: points.at(-1)!.rating, games: points.length }
        : null,
    };
  });

export const getCompetitionStandings = (
  { competitions, games }: StatsData,
  slug: string,
) => {
  const detail = competitions.find(
    ({ competition }) => competition.slug === slug,
  );
  if (!detail) throw new ApiError(404, "Diesen Wettbewerb gibt es nicht");
  return getStandings(detail, games);
};

// Sieger eines Wettbewerbs, sobald das Finale entschieden ist
export const getWinnerName = (
  { competitions, games }: StatsData,
  competitionId: string,
) => {
  const detail = competitions.find(
    ({ competition }) => competition.id === competitionId,
  );
  const winnerId = detail && getStandings(detail, games).ranking[0];
  return detail?.teams.find(({ id }) => id === winnerId)?.name ?? null;
};

const getPlayerCompetitions = (
  { competitions, games }: StatsData,
  playerId: string,
): PlayerProfile["competitions"] =>
  competitions.flatMap((detail) => {
    const team = detail.teams.find(({ players }) =>
      players.some(({ id }) => id === playerId),
    );
    if (!team) return [];
    const { ranking, tables } = getStandings(detail, games);
    const finalPlace = ranking.indexOf(team.id) + 1;
    // Solange das Finale aussteht, gilt in der Liga der Platz in der Tabelle, sobald das Team gespielt hat
    const row =
      detail.competition.type === "league"
        ? tables[0]?.rows.find(({ teamId }) => teamId === team.id)
        : undefined;
    const { id, type, name, slug, season, division } = detail.competition;
    return [
      {
        competition: { id, type, name, slug, season, division },
        team: { id: team.id, name: team.name, logoId: team.logoId },
        place:
          finalPlace ||
          (row && (row.games || row.withdrawn) ? row.place : null),
        isFinished: ranking.length > 0,
        withdrawn: team.withdrawn,
      },
    ];
  });

// Alte Links enthalten den Namen ("Jörn-Beispiel"), eine fruehere Schreibweise oder den Teamnamen aus der Liga
const searchPlayer = (
  { players, aliases, competitions }: StatsData,
  segment: string,
) => {
  const all = [...players.values()];
  const slug = toSlug(getPlayerName(segment.replaceAll("-", " ")));
  return (
    all.find((player) => player.slug === segment.toLowerCase()) ??
    all.find((player) => player.slug === slug) ??
    players.get(aliases.get(slug) ?? "") ??
    competitions
      .flatMap(({ competition, teams }) =>
        competition.type === "league" ? teams : [],
      )
      .find(({ name }) => toSlug(name) === slug)?.players[0]
  );
};

export const findPlayer = (data: StatsData, slug: string) => {
  const player = searchPlayer(data, slug);
  if (!player) throw new ApiError(404, "Diesen Spieler gibt es nicht");
  return player;
};

export const getPlayerDuel = (
  data: StatsData,
  slug: string,
  otherSlug: string,
) =>
  getDuel(
    data.games,
    findPlayer(data, slug).id,
    findPlayer(data, otherSlug).id,
  );

export const getPlayerProfile = (
  data: StatsData,
  slug: string,
  {
    period = "all",
    format = "all",
  }: { period?: StatsPeriod; format?: StatsFormat },
): PlayerProfile => {
  const player = findPlayer(data, slug);
  const now = Date.now();
  const elo = data.playerElo.get(player.id);
  const rank =
    elo &&
    createRanking(data, "players", now).active.find(
      (entry) => entry.playerIds[0] === player.id,
    )?.rank;
  const { opponents, partners, ...stats } = getPlayerStats(
    data.games,
    player.id,
    { now, period, format },
  );
  return {
    player,
    gameCount: data.gameCounts.get(player.id) ?? 0,
    firstGameAt:
      data.games.find(
        ({ isRanked, sides }) =>
          isRanked &&
          sides.some((side) => side.players.some(({ id }) => id === player.id)),
      )?.time ?? null,
    elo: elo
      ? {
          rank: rank ?? null,
          isInactive: !rank && elo.points.length >= ELO_MIN_GAMES,
          rating: elo.points.at(-1)!.rating,
          peak: getEloPeak(elo),
          games: elo.points.length,
          history: elo.points,
        }
      : null,
    throws: getPlayerThrows(data.games, data.events, player.id),
    throwMap: getThrowMap(data.games, data.events, player.id),
    days: getPlayerDays(data.games, player.id),
    competitions: getPlayerCompetitions(data, player.id),
    stats: {
      ...stats,
      opponents: opponents.map(({ playerIds, ...tally }) => ({
        players: playerIds.map((id) => getPlayer(data, id)),
        ...tally,
      })),
      partners: partners.map(({ playerId, ...tally }) => ({
        player: getPlayer(data, playerId),
        ...tally,
      })),
    },
  };
};
