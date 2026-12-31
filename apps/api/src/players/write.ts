import { getPlayerKey, getPlayerName, normalize } from "@bipo/shared";
import type { Db, Prisma } from "@bipo/db";
import { deleteUnusedTeams } from "../competitions/write";
import { ApiError } from "../errors";
import { getWinnerName } from "../stats/service";
import type { StatsData } from "../stats/store";
import { findPlayer, getFreeSlug, lockPlayers, playerSelect } from "./service";

export const renamePlayer = (db: Db, id: string, name: string) =>
  db.$transaction(async (tx) => {
    await lockPlayers(tx);
    const player = await tx.player.findUnique({ where: { id } });
    if (!player) throw new ApiError(404, "Diesen Spieler gibt es nicht");
    const other = await findPlayer(tx, name);
    if (other && other.id !== id)
      throw new ApiError(
        409,
        `${other.name} gibt es schon, führe die beiden zusammen`,
      );
    // Der alte Name fuehrt weiter zum Spieler, der neue darf kein Alias mehr sein
    const [oldKey, newKey] = [getPlayerKey(player.name), getPlayerKey(name)];
    if (oldKey !== newKey) {
      await tx.playerAlias.deleteMany({ where: { key: newKey } });
      await tx.playerAlias.create({ data: { key: oldKey, playerId: id } });
    }
    return tx.player.update({
      where: { id },
      data: {
        name: getPlayerName(name),
        slug: await getFreeSlug(tx, name, id),
      },
      select: playerSelect,
    });
  });

// Gleicher Name und gleiche Spieler = dasselbe Team: Nach dem Zusammenfuehren koennen zwei Teams gleich sein
const mergeEqualTeams = async (
  tx: Prisma.TransactionClient,
  playerId: string,
) => {
  const teams = await tx.team.findMany({
    where: { members: { some: { playerId } } },
    include: { members: true },
    orderBy: { id: "asc" },
  });
  const kept = new Map<string, (typeof teams)[number]>();
  for (const team of teams) {
    const key = [
      normalize(team.name),
      ...team.members.map((member) => member.playerId).sort(),
    ].join();
    const same = kept.get(key);
    if (!same) {
      kept.set(key, team);
      continue;
    }
    const move = { where: { teamId: team.id }, data: { teamId: same.id } };
    await tx.competitionTeam.updateMany(move);
    await tx.stageTeam.updateMany(move);
    await tx.gameSide.updateMany(move);
    await tx.matchup.updateMany({
      where: { team1Id: team.id },
      data: { team1Id: same.id },
    });
    await tx.matchup.updateMany({
      where: { team2Id: team.id },
      data: { team2Id: same.id },
    });
    if (!same.logoId)
      await tx.team.update({
        where: { id: same.id },
        data: { logoId: team.logoId },
      });
    await tx.team.delete({ where: { id: team.id } });
  }
};

// Haengt alles von einem Spieler an einen anderen um. Laesst sich nicht rueckgaengig machen
export const mergePlayers = (db: Db, fromId: string, intoId: string) =>
  db.$transaction(
    async (tx) => {
      if (fromId === intoId)
        throw new ApiError(400, "Das ist derselbe Spieler");
      await lockPlayers(tx);
      const [from, into] = [
        await tx.player.findUnique({
          where: { id: fromId },
          include: { user: true },
        }),
        await tx.player.findUnique({
          where: { id: intoId },
          include: { user: true },
        }),
      ];
      if (!from || !into)
        throw new ApiError(404, "Diesen Spieler gibt es nicht");
      if (from.user && into.user)
        throw new ApiError(409, "Beide Spieler haben ein eigenes Konto");
      // Wer zusammen gespielt hat, kann nicht dieselbe Person sein
      const both = [fromId, intoId].map((playerId) => ({
        players: { some: { playerId } },
      }));
      if (await tx.game.count({ where: { AND: both } }))
        throw new ApiError(409, "Die beiden standen zusammen in einem Spiel");
      if (
        await tx.team.count({
          where: {
            AND: [fromId, intoId].map((playerId) => ({
              members: { some: { playerId } },
            })),
          },
        })
      )
        throw new ApiError(409, "Die beiden sind zusammen in einem Team");
      if (
        await tx.competition.count({
          where: {
            AND: [fromId, intoId].map((playerId) => ({
              teams: { some: { team: { members: { some: { playerId } } } } },
            })),
          },
        })
      )
        throw new ApiError(
          409,
          "Die beiden sind im selben Wettbewerb in verschiedenen Teams",
        );

      const move = { where: { playerId: fromId }, data: { playerId: intoId } };
      await tx.teamMember.updateMany(move);
      await mergeEqualTeams(tx, intoId);
      await tx.gamePlayer.updateMany(move);
      await tx.shot.updateMany(move);
      await tx.mileRun.updateMany(move);
      await tx.user.updateMany(move);
      await tx.playerRequest.updateMany(move);
      await tx.playerAlias.updateMany(move);
      await tx.game.updateMany({
        where: { refereeId: fromId },
        data: { refereeId: intoId },
      });
      await tx.pushFollow.updateMany({
        where: {
          playerId: fromId,
          subscription: { follows: { none: { playerId: intoId } } },
        },
        data: { playerId: intoId },
      });
      if (!into.imageId)
        await tx.player.update({
          where: { id: intoId },
          data: { imageId: from.imageId },
        });
      await tx.player.delete({ where: { id: fromId } });
      await tx.playerAlias.create({
        data: { key: getPlayerKey(from.name), playerId: intoId },
      });
      return tx.player.findUniqueOrThrow({
        where: { id: intoId },
        select: playerSelect,
      });
    },
    { timeout: 15_000 },
  );

const WEEK_MS = 7 * 86_400_000;

// Spiele bleiben stehen, der Platz des Spielers ist dort danach leer. Laesst sich nicht rueckgaengig machen
export const deletePlayer = (db: Db, data: StatsData, id: string) =>
  db.$transaction(
    async (tx) => {
      await lockPlayers(tx);
      const player = await tx.player.findUnique({
        where: { id },
        include: { user: true, teams: true },
      });
      if (!player) throw new ApiError(404, "Diesen Spieler gibt es nicht");
      if (player.user)
        throw new ApiError(409, "Dieser Spieler hat ein eigenes Konto");
      const running = data.competitions.find(
        ({ competition: { id: competitionId, type, startsAt }, teams }) =>
          teams.some(({ players }) =>
            players.some((other) => other.id === id),
          ) &&
          !getWinnerName(data, competitionId) &&
          (type !== "tournament" ||
            (startsAt && startsAt.getTime() > Date.now() - WEEK_MS)),
      );
      if (running)
        throw new ApiError(
          409,
          `${player.name} spielt noch in „${running.competition.name}“ mit, trage dort zuerst jemand anderen ein`,
        );
      await tx.gamePlayer.updateMany({
        where: { playerId: id },
        data: { playerId: null },
      });
      await tx.teamMember.deleteMany({ where: { playerId: id } });
      await deleteUnusedTeams(
        tx,
        player.teams.map(({ teamId }) => teamId),
      );
      await tx.player.delete({ where: { id } });
    },
    { timeout: 15_000 },
  );
