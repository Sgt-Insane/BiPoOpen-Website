import {
  competitionSchema,
  getTeamLogoId,
  type CompetitionDetail,
} from "@bipo/shared";
import type { Db, Prisma } from "@bipo/db";
import { ApiError } from "../errors";
import { playerSelect } from "../players/service";

const newestFirst = [
  { season: "desc" },
  { division: "asc" },
  { startsAt: "desc" },
  { name: "desc" },
] satisfies Prisma.CompetitionOrderByWithRelationInput[];

export const listCompetitions = async (db: Db) => {
  const competitions = await db.competition.findMany({ orderBy: newestFirst });
  // Das Schema prueft die Einstellungen, die in der Datenbank ein freies JSON-Feld sind
  return competitions.map((competition) =>
    competitionSchema.parse(competition),
  );
};

export const detailInclude = {
  teams: {
    include: {
      team: {
        include: {
          members: {
            orderBy: { position: "asc" },
            include: { player: { select: playerSelect } },
          },
        },
      },
    },
    orderBy: { team: { name: "asc" } },
  },
  stages: {
    orderBy: { position: "asc" },
    include: {
      teams: { orderBy: { position: "asc" } },
      matchups: { orderBy: { position: "asc" } },
    },
  },
} satisfies Prisma.CompetitionInclude;

export const toDetail = (
  competition: Prisma.CompetitionGetPayload<{ include: typeof detailInclude }>,
): CompetitionDetail => ({
  competition: competitionSchema.parse(competition),
  teams: competition.teams.map(({ team, withdrawn, logoId }) => ({
    id: team.id,
    name: team.name,
    shortName: team.shortName,
    withdrawn,
    logoId: getTeamLogoId(team, logoId),
    players: team.members.map(({ player }) => player),
  })),
  stages: competition.stages.map(
    ({ teams, matchups, id, type, name, bestOf }) => ({
      id,
      type,
      name,
      bestOf,
      teamIds: teams.map(({ teamId }) => teamId),
      matchups: matchups.map(({ id, team1Id, team2Id, isBye }) => ({
        id,
        team1Id,
        team2Id,
        isBye,
      })),
    }),
  ),
});

export const getCompetition = async (db: Db, slug: string) => {
  const competition = await db.competition.findUnique({
    where: { slug },
    include: detailInclude,
  });
  if (!competition) throw new ApiError(404, "Diesen Wettbewerb gibt es nicht");
  return toDetail(competition);
};

export const listCompetitionDetails = async (db: Db) =>
  (
    await db.competition.findMany({
      orderBy: newestFirst,
      include: detailInclude,
    })
  ).map(toDetail);
