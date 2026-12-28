import type { Db } from "../index";
import type { Rows } from "./transform";

// Ersetzt alle Spieldaten in einer Transaktion: Scheitert der Import, bleibt der alte Stand.
// Konten und Push-Anmeldungen bleiben, auch ihre Verknuepfung mit Spielern (deren ids sind bei jedem Import gleich).
export const load = (db: Db, rows: Rows) =>
  db.$transaction(
    async (tx) => {
      const users = await tx.user.findMany({
        where: { playerId: { not: null } },
        select: { id: true, playerId: true },
      });
      const follows = await tx.pushFollow.findMany();

      // Reihenfolge nach Fremdschluesseln, der Rest haengt per Cascade daran
      await tx.game.deleteMany();
      await tx.competition.deleteMany();
      await tx.team.deleteMany();
      await tx.player.deleteMany();
      await tx.location.deleteMany();
      await tx.media.deleteMany();

      await tx.player.createMany({ data: rows.players });
      await tx.team.createMany({ data: rows.teams });
      await tx.teamMember.createMany({ data: rows.teamMembers });
      await tx.location.createMany({ data: rows.locations });
      await tx.competition.createMany({ data: rows.competitions });
      await tx.competitionTeam.createMany({ data: rows.competitionTeams });
      await tx.stage.createMany({ data: rows.stages });
      await tx.stageTeam.createMany({ data: rows.stageTeams });
      await tx.matchup.createMany({ data: rows.matchups });
      await tx.game.createMany({ data: rows.games });
      await tx.gameSide.createMany({ data: rows.gameSides });
      await tx.gamePlayer.createMany({ data: rows.gamePlayers });
      await tx.gameEvent.createMany({ data: rows.gameEvents });
      await tx.shot.createMany({ data: rows.shots });
      await tx.mileRun.createMany({ data: rows.mileRuns });

      const playerIds = new Set(rows.players.map(({ id }) => id));
      for (const { id, playerId } of users)
        if (playerId && playerIds.has(playerId))
          await tx.user.update({ where: { id }, data: { playerId } });
      await tx.pushFollow.createMany({
        data: follows.filter(({ playerId }) => playerIds.has(playerId)),
      });
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
