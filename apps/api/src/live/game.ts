import {
  findPlace,
  getTeamLogoId,
  type Game,
  type LiveCreate,
} from "@bipo/shared";
import type { Prisma } from "@bipo/db";
import { ApiError } from "../errors";
import { findPlayer, playerSelect } from "../players/service";

// Teams, Spieler und Ort eines Live-Spiels, wie sie die Webseite anzeigt.
// Gespeichert wird hier noch nichts: Neue Namen werden erst mit dem Eintragen zu Spielern

type LiveGameInput = Omit<LiveCreate, "device" | "state">;

const getSides = async (
  db: Prisma.TransactionClient,
  { stageId, sides }: LiveGameInput,
) => {
  const teamIds = sides.map(({ teamId }) => teamId);
  if (!stageId) {
    if (teamIds.some(Boolean))
      throw new ApiError(400, "Offene Spiele haben keine Teams");
    return Promise.all(
      sides.map(async ({ players }) => ({
        team: null,
        score: 0,
        players: await Promise.all(
          players.map(async ({ name }) => {
            const player = await findPlayer(db, name);
            return {
              player: player
                ? {
                    id: player.id,
                    name: player.name,
                    slug: player.slug,
                    imageId: player.imageId,
                  }
                : { id: crypto.randomUUID(), name, slug: "", imageId: null },
              score: 0,
            };
          }),
        ),
      })),
    );
  }
  return Promise.all(
    sides.map(async ({ teamId }) => {
      const entry =
        teamId &&
        (await db.competitionTeam.findFirst({
          where: {
            teamId,
            withdrawn: false,
            competition: { stages: { some: { id: stageId } } },
          },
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
        }));
      if (!entry)
        throw new ApiError(
          400,
          "Ein Team nimmt an diesem Wettbewerb nicht (mehr) teil",
        );
      const { team, logoId } = entry;
      return {
        team: {
          id: team.id,
          name: team.name,
          shortName: team.shortName,
          logoId: getTeamLogoId(team, logoId),
        },
        score: 0,
        players: team.members.map(({ player }) => ({ player, score: 0 })),
      };
    }),
  );
};

export const createLiveGameView = async (
  db: Prisma.TransactionClient,
  id: string,
  input: LiveGameInput,
): Promise<Game> => {
  const { stageId, matchupId, location } = input;
  const stage = stageId
    ? await db.stage.findUnique({
        where: { id: stageId },
        include: { competition: true },
      })
    : null;
  if (stageId && !stage) throw new ApiError(400, "Diese Runde gibt es nicht");
  if (
    matchupId &&
    !(await db.matchup.count({
      where: { id: matchupId, stageId: stageId ?? undefined },
    }))
  )
    throw new ApiError(400, "Diese Paarung gibt es in der Runde nicht");
  const [side1, side2] = await getSides(db, input);
  const place =
    location && !location.approx
      ? findPlace(
          location,
          await db.location.findMany({ where: { isFixed: true } }),
        )
      : null;
  const competition = stage?.competition;
  return {
    id,
    matchupId: matchupId ?? null,
    playedAt: null,
    endedAt: null,
    referee: null,
    cupColors: [],
    hasEvents: false,
    elo: null,
    deletedAt: null,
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
    stage: stage && { id: stage.id, type: stage.type, name: stage.name },
    location: place
      ? {
          id: place.id,
          name: place.name,
          address: place.address,
          lat: place.lat,
          lng: place.lng,
          approx: place.approx,
        }
      : location
        ? { id: crypto.randomUUID(), ...location }
        : null,
    sides: [side1!, side2!],
  };
};
