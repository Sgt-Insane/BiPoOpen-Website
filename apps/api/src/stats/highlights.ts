import {
  getStandings,
  getWinner,
  type CompetitionDetail,
  type Highlights,
  type StatGame,
} from "@bipo/shared";
import { getMilesHighlight } from "./miles";
import { getPlayer } from "./service";
import type { StatsData } from "./store";

const TOP_COUNT = 3;
// Ab so vielen Spielen im Monat zaehlt die Siegquote
const MIN_MONTH_GAMES = 4;

const getTeam = ({ teams }: CompetitionDetail, id: string | null) =>
  teams.find((team) => team.id === id);
const getTeamName = (detail: CompetitionDetail, id: string | null) =>
  getTeam(detail, id)?.name ?? "";

const getLeagues = (
  competitions: CompetitionDetail[],
  games: StatGame[],
): Highlights["leagues"] =>
  competitions
    .flatMap((detail) => {
      const { season, division } = detail.competition;
      const { tables, ranking } = getStandings(detail, games);
      const rows = tables[0]?.rows ?? [];
      if (!season || !division || !rows.some((row) => row.games)) return [];
      return [
        {
          season,
          division,
          winnerName: ranking[0] ? getTeamName(detail, ranking[0]) : null,
          top: rows
            .slice(0, TOP_COUNT)
            .map(({ teamId, place, wins, losses, hits, hitsAgainst }) => ({
              name: getTeamName(detail, teamId),
              logoId: getTeam(detail, teamId)?.logoId ?? null,
              place,
              wins,
              losses,
              difference: hits - hitsAgainst,
            })),
        },
      ];
    })
    .sort((a, b) => a.division - b.division);

const getCup = (
  detail: CompetitionDetail | undefined,
  games: StatGame[],
): Highlights["cup"] => {
  const stage = detail?.stages.at(-1);
  if (!detail || !stage || !detail.competition.season) return null;
  const { matchups, ranking } = getStandings(detail, games);
  const pairings = stage.matchups.filter(({ isBye }) => !isBye);
  const lastGame = games.findLast(
    ({ competitionId }) => competitionId === detail.competition.id,
  );
  return {
    season: detail.competition.season,
    round: stage.name,
    bestOf: stage.bestOf,
    decided: pairings.filter(
      ({ id }) =>
        matchups.find(({ matchupId }) => matchupId === id)?.winnerTeamId,
    ).length,
    total: pairings.length,
    winnerName: ranking[0] ? getTeamName(detail, ranking[0]) : null,
    lastGame: lastGame
      ? {
          names: [
            getTeamName(detail, lastGame.sides[0].teamId),
            getTeamName(detail, lastGame.sides[1].teamId),
          ],
          scores: [lastGame.sides[0].score, lastGame.sides[1].score],
        }
      : null,
  };
};

const getMonthTop = (data: StatsData, games: StatGame[]) => {
  const tallies = new Map<string, { games: number; wins: number }>();
  for (const game of games) {
    const winner = getWinner(game);
    for (const [index, side] of game.sides.entries())
      for (const { id } of side.players) {
        if (!id) continue;
        const tally = tallies.get(id) ?? { games: 0, wins: 0 };
        tally.games++;
        if (winner === index) tally.wins++;
        tallies.set(id, tally);
      }
  }
  return [...tallies]
    .filter(([, { games }]) => games >= MIN_MONTH_GAMES)
    .sort(
      ([, a], [, b]) => b.wins / b.games - a.wins / a.games || b.wins - a.wins,
    )
    .slice(0, TOP_COUNT)
    .map(([id, tally]) => ({ player: getPlayer(data, id), ...tally }));
};
// Am Monatsanfang gibt es oft noch keine Spiele, dann zaehlt der letzte Monat
const getMonth = (data: StatsData, now: Date): Highlights["month"] => {
  for (const monthsAgo of [0, 1]) {
    const start = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - monthsAgo + 1, 1);
    const games = data.games.filter(
      ({ kind, time }) =>
        kind === "open" && time >= start.getTime() && time < end.getTime(),
    );
    if (games.length)
      return {
        month: start.getMonth(),
        isCurrent: monthsAgo === 0,
        games: games.length,
        top: getMonthTop(data, games),
      };
  }
  return null;
};

// Das neueste gewertete Turnier, dessen Finale entschieden ist
const getTournament = (
  competitions: CompetitionDetail[],
  games: StatGame[],
): Highlights["tournament"] => {
  const finished = competitions
    .filter(
      ({ competition }) =>
        competition.type === "tournament" &&
        competition.isRanked &&
        competition.startsAt,
    )
    .sort(
      (a, b) =>
        b.competition.startsAt!.getTime() - a.competition.startsAt!.getTime(),
    );
  for (const detail of finished) {
    const { ranking } = getStandings(detail, games);
    if (!ranking.length) continue;
    const { name, slug } = detail.competition;
    return {
      name,
      slug,
      podium: ranking.slice(0, TOP_COUNT).map((id) => ({
        name: getTeamName(detail, id),
        players:
          getTeam(detail, id)?.players.map((player) => player.name) ?? [],
      })),
    };
  }
  return null;
};

const getNext = (
  competitions: CompetitionDetail[],
  now: Date,
): Highlights["next"] => {
  const { name, slug, startsAt, isRegistrationOpen } =
    competitions.find(({ competition }) => competition.isNext)?.competition ??
    {};
  return name && slug && startsAt && startsAt > now
    ? { name, slug, startsAt, isRegistrationOpen: !!isRegistrationOpen }
    : null;
};
const getRegistrations = (
  { competitions, locations }: StatsData,
  now: Date,
): Highlights["registrations"] =>
  competitions
    .map(({ competition }) => competition)
    .filter(
      ({ isRegistrationOpen, startsAt }) =>
        isRegistrationOpen && (!startsAt || startsAt > now),
    )
    .map(({ name, slug, startsAt, locationId }) => ({
      name,
      slug,
      startsAt,
      place: locations.find(({ id }) => id === locationId)?.name ?? null,
    }));

export const getHighlights = (data: StatsData, now: Date): Highlights => {
  const { competitions, games } = data;
  const season = competitions
    .flatMap(({ competition }) => competition.season ?? [])
    .sort()
    .at(-1);
  const current = competitions.filter(
    ({ competition }) => season && competition.season === season,
  );
  return {
    leagues: getLeagues(
      current.filter(({ competition }) => competition.type === "league"),
      games,
    ),
    cup: getCup(
      current.find(({ competition }) => competition.type === "cup"),
      games,
    ),
    month: getMonth(data, now),
    next: getNext(competitions, now),
    registrations: getRegistrations(data, now),
    tournament: getTournament(competitions, games),
    miles: getMilesHighlight(data),
  };
};
