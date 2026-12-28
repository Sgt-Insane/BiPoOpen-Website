import {
  getPlayerKey,
  normalize,
  type Registration,
  type RegistrationCreate,
} from "@bipo/shared";
import type { Db, Prisma } from "@bipo/db";
import { requireCompetition } from "../competitions/progress";
import { addTeamTo } from "../competitions/write";
import { ApiError } from "../errors";
import { assignTeamLogo } from "../media/service";
import type { Media } from "../media/store";

const select = {
  id: true,
  teamName: true,
  players: true,
  logoId: true,
  createdAt: true,
} satisfies Prisma.RegistrationSelect;

const getTournament = async (db: Prisma.TransactionClient, slug: string) => {
  const competition = await db.competition.findUnique({ where: { slug } });
  if (competition?.type !== "tournament")
    throw new ApiError(404, "Dieses Turnier gibt es nicht");
  return competition;
};

export const listRegistrations = async (
  db: Db,
  slug: string,
): Promise<Registration[]> =>
  db.registration.findMany({
    where: { competitionId: (await getTournament(db, slug)).id },
    select,
    orderBy: { createdAt: "asc" },
  });

export const createRegistration = async (
  db: Db,
  media: Media,
  slug: string,
  { teamName, player1, player2, logo }: RegistrationCreate,
) => {
  const create = async (tx: Prisma.TransactionClient, logoId?: string) => {
    const { id: competitionId } = await getTournament(tx, slug);
    // Sperrt das Turnier: Zwei gleiche Anmeldungen zugleich sehen sich sonst nicht
    const { detail } = await requireCompetition(tx, competitionId);
    const { isRegistrationOpen, startsAt } = detail.competition;
    if (!isRegistrationOpen || (startsAt && startsAt < new Date()))
      throw new ApiError(409, "Die Anmeldung ist geschlossen");
    const others = [
      ...detail.teams.map((team) => ({
        teamName: team.name,
        players: team.players.map(({ name }) => name),
      })),
      ...(await tx.registration.findMany({ where: { competitionId }, select })),
    ];
    if (
      others.some((other) => normalize(other.teamName) === normalize(teamName))
    )
      throw new ApiError(409, "Ein Team mit diesem Namen ist schon angemeldet");
    const players = [player1, player2];
    if (getPlayerKey(player1) === getPlayerKey(player2))
      throw new ApiError(400, "Trage zwei verschiedene Spieler ein");
    const taken = players.find((player) =>
      others.some((other) =>
        other.players.some(
          (name) => getPlayerKey(name) === getPlayerKey(player),
        ),
      ),
    );
    if (taken)
      throw new ApiError(409, `${taken} ist schon in einem Team angemeldet`);
    await tx.registration.create({
      data: { competitionId, teamName, players, logoId },
    });
  };
  await (logo ? media.save(logo, create) : db.$transaction((tx) => create(tx)));
};

const getRegistration = async (db: Prisma.TransactionClient, id: string) => {
  const registration = await db.registration.findUnique({ where: { id } });
  if (!registration)
    throw new ApiError(404, "Diese Anmeldung gibt es nicht mehr");
  return registration;
};

export const acceptRegistration = (db: Db, id: string) =>
  db.$transaction(async (tx) => {
    const { competitionId, teamName, players, logoId } = await getRegistration(
      tx,
      id,
    );
    const { slug, teamId } = await addTeamTo(tx, competitionId, {
      name: teamName,
      players,
    });
    if (logoId) await assignTeamLogo(tx, competitionId, teamId, logoId);
    await tx.registration.delete({ where: { id } });
    return slug;
  });

export const deleteRegistration = async (db: Db, media: Media, id: string) => {
  await getRegistration(db, id);
  await db.registration.delete({ where: { id } });
  await media.removeUnused();
};
