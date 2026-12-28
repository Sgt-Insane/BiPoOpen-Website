import type { Db } from "../index";
import type { Rows } from "./transform";

// Schreibt alles in einer Transaktion: entweder ist der Import vollstaendig oder die Datenbank bleibt leer.
export const load = (db: Db, rows: Rows) =>
  db.$transaction(
    async (tx) => {
      // Reihenfolge nach Fremdschluesseln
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
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
