import {
  gameEventSchema,
  getTeamLogoId,
  type Game,
  type GameDetail,
  type GameQuery,
} from "@bipo/shared";
import { Prisma, type Db } from "@bipo/db";
import { ApiError } from "../errors";
import { playerSelect } from "../players/service";
import type { Stats, StatsData } from "../stats/store";

export const gameInclude = {
  stage: {
    include: {
      competition: {
        include: {
          location: true,
          teams: { where: { logoId: { not: null } } },
        },
      },
    },
  },
  location: true,
  referee: true,
  sides: {
    orderBy: { side: "asc" },
    include: {
      team: true,
      players: {
        orderBy: { position: "asc" },
        include: { player: { select: playerSelect } },
      },
    },
  },
  // Fuer die Liste reicht, ob es Wuerfe gibt
  events: { take: 1, select: { seq: true } },
  video: { select: { hiddenAt: true } },
} satisfies Prisma.GameInclude;

export type GameRow = Prisma.GameGetPayload<{ include: typeof gameInclude }>;

export const toGame = (row: GameRow, gameElo: StatsData["gameElo"]): Game => {
  const competition = row.stage?.competition;
  const location = row.location ?? competition?.location ?? null;
  const [side1, side2] = row.sides.map(({ team, score, players }) => ({
    team: team && {
      id: team.id,
      name: team.name,
      shortName: team.shortName,
      logoId: getTeamLogoId(
        team,
        competition?.teams.find(({ teamId }) => teamId === team.id)?.logoId,
      ),
    },
    score,
    players: players.map(({ player, score }) => ({ player, score })),
  }));
  if (!side1 || !side2)
    throw new Error(`Spiel ${row.id} hat keine zwei Seiten`);
  return {
    id: row.id,
    competition: competition
      ? {
          id: competition.id,
          type: competition.type,
          name: competition.name,
          slug: competition.slug,
          startsAt: competition.startsAt,
          isRanked: competition.isRanked,
        }
      : null,
    stage: row.stage && {
      id: row.stage.id,
      type: row.stage.type,
      name: row.stage.name,
    },
    matchupId: row.matchupId,
    playedAt: row.playedAt,
    endedAt: row.endedAt,
    location: location && {
      id: location.id,
      name: location.name,
      address: location.address,
      lat: location.lat,
      lng: location.lng,
      approx: location.approx,
    },
    referee: row.referee?.name ?? row.refereeName,
    cupColors: row.cupColors,
    sides: [side1, side2],
    hasEvents: row.events.length > 0,
    hasVideo: !!row.video && !row.video.hiddenAt,
    elo: gameElo.get(row.id) ?? null,
    deletedAt: row.deletedAt,
  };
};

export const listGames = async (
  db: Db,
  stats: Stats,
  { limit = 50, offset = 0, ...query }: GameQuery,
) => {
  const conditions = [
    query.deleted
      ? Prisma.sql`g.deleted_at IS NOT NULL`
      : Prisma.sql`g.deleted_at IS NULL`,
  ];
  if (query.kind === "open") conditions.push(Prisma.sql`g.stage_id IS NULL`);
  else if (query.kind)
    conditions.push(Prisma.sql`c.type = ${query.kind}::competition_type`);
  if (query.withoutTournaments)
    conditions.push(Prisma.sql`c.type IS DISTINCT FROM 'tournament'`);
  if (query.onlyRanked)
    conditions.push(Prisma.sql`c.is_ranked IS DISTINCT FROM false`);
  if (query.competitionId)
    conditions.push(Prisma.sql`c.id = ${query.competitionId}::uuid`);
  if (query.playerId)
    conditions.push(
      Prisma.sql`EXISTS (SELECT 1 FROM game_players p WHERE p.game_id = g.id AND p.player_id = ${query.playerId}::uuid)`,
    );
  if (query.locationId)
    conditions.push(
      Prisma.sql`COALESCE(g.location_id, c.location_id) = ${query.locationId}::uuid`,
    );
  if (query.ids)
    conditions.push(
      query.ids.length
        ? Prisma.sql`g.id IN (${Prisma.join(query.ids.map((id) => Prisma.sql`${id}::uuid`))})`
        : Prisma.sql`false`,
    );
  if (query.search) {
    const pattern = `%${query.search.replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(Prisma.sql`(EXISTS (SELECT 1 FROM game_players gp JOIN players p ON p.id = gp.player_id WHERE gp.game_id = g.id AND p.name ILIKE ${pattern})
            OR EXISTS (SELECT 1 FROM game_sides gs JOIN teams t ON t.id = gs.team_id WHERE gs.game_id = g.id AND t.name ILIKE ${pattern}))`);
  }
  const source = Prisma.sql`FROM games g LEFT JOIN stages s ON s.id = g.stage_id LEFT JOIN competitions c ON c.id = s.competition_id WHERE ${Prisma.join(conditions, " AND ")}`;

  // SQL von Hand: Ohne eigene Uhrzeit zaehlt der Beginn des Turniers, danach kann Prisma nicht sortieren
  const [ids, [count]] = await Promise.all([
    db.$queryRaw<{ id: string }[]>`SELECT g.id ${source}
            ORDER BY COALESCE(g.played_at, c.starts_at) DESC NULLS LAST, s.position DESC, g.id DESC LIMIT ${limit} OFFSET ${offset}`,
    db.$queryRaw<{ total: number }[]>`SELECT COUNT(*)::int AS total ${source}`,
  ]);
  const { gameElo } = await stats.get();
  const rows = await db.game.findMany({
    where: { id: { in: ids.map(({ id }) => id) } },
    include: gameInclude,
  });
  const games = new Map(rows.map((row) => [row.id, toGame(row, gameElo)]));
  return {
    games: ids.flatMap(({ id }) => games.get(id) ?? []),
    total: count!.total,
  };
};

export const getGame = async (
  db: Db,
  stats: Stats,
  id: string,
  canSeeDeleted: boolean,
): Promise<GameDetail> => {
  const row = await db.game.findUnique({
    where: { id },
    include: { ...gameInclude, events: { orderBy: { seq: "asc" } } },
  });
  if (!row || (row.deletedAt && !canSeeDeleted))
    throw new ApiError(404, "Dieses Spiel gibt es nicht");
  return {
    ...toGame(row, (await stats.get()).gameElo),
    events: row.events.map(({ type, data, side, position, time }) =>
      gameEventSchema.parse({ type, data, side, position, time }),
    ),
  };
};
