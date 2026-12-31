import type { Db, Prisma } from "./index";

// Alle Spieldaten, wie sie in den Tabellen stehen. Damit fuellen sich staging und local, und die Tests ihre Datenbank
export type Snapshot = {
  media: Prisma.MediaCreateManyInput[];
  players: Prisma.PlayerCreateManyInput[];
  teams: Prisma.TeamCreateManyInput[];
  teamMembers: Prisma.TeamMemberCreateManyInput[];
  locations: Prisma.LocationCreateManyInput[];
  competitions: Prisma.CompetitionCreateManyInput[];
  competitionTeams: Prisma.CompetitionTeamCreateManyInput[];
  stages: Prisma.StageCreateManyInput[];
  stageTeams: Prisma.StageTeamCreateManyInput[];
  matchups: Prisma.MatchupCreateManyInput[];
  games: Prisma.GameCreateManyInput[];
  gameSides: Prisma.GameSideCreateManyInput[];
  gamePlayers: Prisma.GamePlayerCreateManyInput[];
  gameEvents: Prisma.GameEventCreateManyInput[];
  shots: Prisma.ShotCreateManyInput[];
  mileRuns: Prisma.MileRunCreateManyInput[];
};

// Der Abzug ist oeffentlich: nur, was auch auf der Seite steht. Konten, Push-Anmeldungen, geloeschte Spiele,
// fruehere Namen und offene Anmeldungen zu Turnieren gehoeren nicht hinein
export const readSnapshot = (db: Db) =>
  db.$transaction(
    async (tx) => {
      const game = { deletedAt: null };
      return {
        media: await tx.media.findMany({
          where: {
            OR: [
              { players: { some: {} } },
              { teams: { some: {} } },
              { winterTeams: { some: {} } },
              { competitionTeams: { some: {} } },
            ],
          },
        }),
        players: await tx.player.findMany(),
        teams: await tx.team.findMany(),
        teamMembers: await tx.teamMember.findMany(),
        locations: await tx.location.findMany({
          where: {
            OR: [
              { isFixed: true },
              { games: { some: game } },
              { competitions: { some: {} } },
            ],
          },
        }),
        competitions: await tx.competition.findMany(),
        competitionTeams: await tx.competitionTeam.findMany(),
        stages: await tx.stage.findMany(),
        stageTeams: await tx.stageTeam.findMany(),
        matchups: await tx.matchup.findMany(),
        games: await tx.game.findMany({
          where: game,
          omit: { createdById: true, deletedAt: true },
        }),
        gameSides: await tx.gameSide.findMany({ where: { game } }),
        gamePlayers: await tx.gamePlayer.findMany({ where: { game } }),
        gameEvents: await tx.gameEvent.findMany({ where: { game } }),
        shots: await tx.shot.findMany(),
        mileRuns: await tx.mileRun.findMany({
          where: { OR: [{ gameId: null }, { game }] },
        }),
      };
    },
    // Alle Tabellen vom selben Zeitpunkt, auch wenn gerade jemand eintraegt
    { isolationLevel: "RepeatableRead", timeout: 60_000 },
  );

// Ersetzt alle Spieldaten in einer Transaktion: Scheitert es, bleibt der alte Stand.
// Konten und Push-Anmeldungen bleiben, auch ihre Verknuepfung mit Spielern, die es weiterhin gibt
export const loadSnapshot = (db: Db, snapshot: Snapshot) =>
  db.$transaction(
    async (tx) => {
      const users = await tx.user.findMany({
        where: { playerId: { not: null } },
        select: { id: true, playerId: true },
      });
      const follows = await tx.pushFollow.findMany();
      const requests = await tx.playerRequest.findMany({
        where: { playerId: { not: null } },
      });

      // Reihenfolge nach Fremdschluesseln, der Rest haengt per Cascade daran
      await tx.game.deleteMany();
      await tx.competition.deleteMany();
      await tx.team.deleteMany();
      await tx.player.deleteMany();
      await tx.location.deleteMany();
      await tx.media.deleteMany();

      await tx.media.createMany({ data: snapshot.media });
      await tx.player.createMany({ data: snapshot.players });
      await tx.team.createMany({ data: snapshot.teams });
      await tx.teamMember.createMany({ data: snapshot.teamMembers });
      await tx.location.createMany({ data: snapshot.locations });
      await tx.competition.createMany({ data: snapshot.competitions });
      await tx.competitionTeam.createMany({ data: snapshot.competitionTeams });
      await tx.stage.createMany({ data: snapshot.stages });
      await tx.stageTeam.createMany({ data: snapshot.stageTeams });
      await tx.matchup.createMany({ data: snapshot.matchups });
      await tx.game.createMany({ data: snapshot.games });
      await tx.gameSide.createMany({ data: snapshot.gameSides });
      await tx.gamePlayer.createMany({ data: snapshot.gamePlayers });
      await tx.gameEvent.createMany({ data: snapshot.gameEvents });
      await tx.shot.createMany({ data: snapshot.shots });
      await tx.mileRun.createMany({ data: snapshot.mileRuns });

      const playerIds = new Set(snapshot.players.map(({ id }) => id));
      for (const { id, playerId } of users)
        if (playerId && playerIds.has(playerId))
          await tx.user.update({ where: { id }, data: { playerId } });
      await tx.playerRequest.createMany({
        data: requests.filter(({ playerId }) => playerIds.has(playerId!)),
      });
      await tx.pushFollow.createMany({
        data: follows.filter(({ playerId }) => playerIds.has(playerId)),
      });
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
