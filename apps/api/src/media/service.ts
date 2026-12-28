import type { Db, Prisma } from "@bipo/db";
import { ApiError } from "../errors";
import type { Media } from "./store";

export const setPlayerImage = (media: Media, playerId: string, file: Blob) =>
  media.save(file, async (tx, imageId) => {
    if (!(await tx.player.findUnique({ where: { id: playerId } })))
      throw new ApiError(404, "Diesen Spieler gibt es nicht");
    await tx.player.update({ where: { id: playerId }, data: { imageId } });
  });

export const removePlayerImage = async (
  db: Db,
  media: Media,
  playerId: string,
) => {
  const player = await db.player.findUnique({ where: { id: playerId } });
  if (!player?.imageId) throw new ApiError(404, "Dieser Spieler hat kein Bild");
  await db.player.update({ where: { id: playerId }, data: { imageId: null } });
  await media.removeUnused();
};

// Neues Logo fuer ein Team in diesem Jahr. Fruehere Jahre behalten ihr damaliges
export const assignTeamLogo = async (
  tx: Prisma.TransactionClient,
  competitionId: string,
  teamId: string,
  logoId: string,
) => {
  const entry = await tx.competitionTeam.findUnique({
    where: { competitionId_teamId: { competitionId, teamId } },
    include: { competition: true, team: true },
  });
  if (!entry) throw new ApiError(404, "Dieses Team nimmt nicht teil");
  const getYear = ({
    season,
    startsAt,
  }: {
    season: string | null;
    startsAt: Date | null;
  }) => season ?? startsAt?.getFullYear().toString();
  const others = await tx.competitionTeam.findMany({
    where: { teamId, logoId: null, competitionId: { not: competitionId } },
    include: { competition: true },
  });
  const earlier = others
    .filter(
      (other) => getYear(other.competition) !== getYear(entry.competition),
    )
    .map((other) => other.competitionId);
  await tx.competitionTeam.updateMany({
    where: { teamId, competitionId: { in: earlier } },
    data: { logoId: entry.team.logoId },
  });
  await tx.competitionTeam.update({
    where: { competitionId_teamId: { competitionId, teamId } },
    data: { logoId: null },
  });
  // Das Winterlogo war eine Fassung des alten Logos
  await tx.team.update({
    where: { id: teamId },
    data: { logoId, winterLogoId: null },
  });
};
export const setTeamLogo = (
  media: Media,
  competitionId: string,
  teamId: string,
  file: Blob,
) =>
  media.save(file, (tx, logoId) =>
    assignTeamLogo(tx, competitionId, teamId, logoId),
  );
