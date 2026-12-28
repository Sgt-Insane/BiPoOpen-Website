import {
  findPlace,
  getDistance,
  getPlayerKey,
  SAME_PLACE_METERS,
  type GameCreate,
  type GameEvent,
  type GameUpdate,
  type LocationInput,
  type Permission,
  type Viewer,
} from "@bipo/shared";
import type { Db, Prisma } from "@bipo/db";
import { withProgress } from "../competitions/progress";
import { ApiError } from "../errors";
import { findOrCreatePlayer, findPlayer } from "../players/service";

type Tx = Prisma.TransactionClient;
type SideRow = {
  teamId: string | null;
  score: number;
  players: { playerId: string | null; score: number | null }[];
};

const requirePermission = (viewer: Viewer, permission: Permission) => {
  if (!viewer.permissions.includes(permission))
    throw new ApiError(viewer.user ? 403 : 401, "Dafür fehlt dir das Recht");
};

// Eine Paarung nimmt nur so viele Spiele auf, wie sie braucht
const checkSeriesIsOpen = async (
  tx: Tx,
  matchupId: string,
  bestOf: number,
  gameId: string,
) => {
  const games = await tx.game.findMany({
    where: { matchupId, deletedAt: null, id: { not: gameId } },
    include: { sides: true },
  });
  const wins = new Map<string | null, number>();
  for (const { sides } of games) {
    const winner = sides.reduce((best, side) =>
      side.score > best.score ? side : best,
    );
    wins.set(winner.teamId, (wins.get(winner.teamId) ?? 0) + 1);
  }
  if (Math.max(0, ...wins.values()) > bestOf / 2)
    throw new ApiError(409, "Diese Paarung ist schon entschieden");
};

// Hauptrunde der Liga: jeder zweimal gegen jeden
const checkPairIsOpen = async (
  tx: Tx,
  stageId: string,
  teamIds: string[],
  gameId: string,
) => {
  const played = await tx.game.count({
    where: {
      stageId,
      deletedAt: null,
      id: { not: gameId },
      AND: teamIds.map((teamId) => ({ sides: { some: { teamId } } })),
    },
  });
  if (played >= 2)
    throw new ApiError(
      409,
      "Hin- und Rückspiel dieser beiden Teams sind schon gespielt",
    );
};

const checkIsOpen = async (
  tx: Tx,
  stage: { id: string; bestOf: number },
  matchupId: string | null | undefined,
  teamIds: string[],
  gameId: string,
) =>
  matchupId
    ? checkSeriesIsOpen(tx, matchupId, stage.bestOf, gameId)
    : checkPairIsOpen(tx, stage.id, teamIds, gameId);

const getOpenSides = async (tx: Tx, input: GameUpdate): Promise<SideRow[]> => {
  if (input.matchupId || input.sides.some((side) => side.teamId))
    throw new ApiError(400, "Offene Spiele haben weder Paarung noch Teams");
  const names = input.sides
    .flatMap((side) => side.players.map((player) => getPlayerKey(player.name)))
    .filter(Boolean);
  if (new Set(names).size < names.length)
    throw new ApiError(400, "Ein Spieler ist doppelt eingetragen");

  const sides: SideRow[] = [];
  for (const { score, players } of input.sides) {
    const rows: SideRow["players"] = [];
    // Nacheinander: Eine Transaktion hat nur eine Verbindung
    for (const player of players)
      rows.push({
        playerId: player.name
          ? (await findOrCreatePlayer(tx, player.name)).id
          : null,
        score: player.score,
      });
    sides.push({ teamId: null, score, players: rows });
  }
  return sides;
};

const getCompetitionSides = async (
  tx: Tx,
  input: GameUpdate,
  stageId: string,
  gameId: string,
  viewer: Viewer,
): Promise<SideRow[]> => {
  const stage = await tx.stage.findUnique({
    where: { id: stageId },
    include: { competition: { include: { teams: true } } },
  });
  if (!stage) throw new ApiError(400, "Diese Runde gibt es nicht");
  if (stage.competition.type === "tournament")
    requirePermission(viewer, "competition.manage");

  const teamIds = input.sides.map((side) => side.teamId ?? null);
  if (!teamIds[0] || !teamIds[1] || teamIds[0] === teamIds[1])
    throw new ApiError(400, "Es fehlen zwei verschiedene Teams");
  if (
    !teamIds.every((teamId) =>
      stage.competition.teams.some(
        (team) => team.teamId === teamId && !team.withdrawn,
      ),
    )
  )
    throw new ApiError(
      400,
      "Ein Team nimmt an diesem Wettbewerb nicht (mehr) teil",
    );
  if (input.sides[0].score === input.sides[1].score)
    throw new ApiError(
      400,
      "Ein Unentschieden gibt es nur bei offenen Spielen",
    );

  if (input.matchupId) {
    const matchup = await tx.matchup.findFirst({
      where: { id: input.matchupId, stageId },
    });
    if (!matchup)
      throw new ApiError(400, "Diese Paarung gibt es in der Runde nicht");
    if (
      !teamIds.includes(matchup.team1Id) ||
      !teamIds.includes(matchup.team2Id)
    )
      throw new ApiError(400, "Die Teams passen nicht zur Paarung");
  } else if (stage.type !== "season")
    throw new ApiError(400, "Es fehlt die Paarung");
  await checkIsOpen(tx, stage, input.matchupId, teamIds as string[], gameId);

  const members = await tx.teamMember.findMany({
    where: { teamId: { in: teamIds as string[] } },
    orderBy: { position: "asc" },
    include: { player: true },
  });
  return input.sides.map(({ score, players }, side) => {
    const team = members.filter((member) => member.teamId === teamIds[side]);
    if (players.length !== team.length)
      throw new ApiError(400, "Die Zahl der Spieler passt nicht zum Team");
    return {
      teamId: teamIds[side]!,
      score,
      players: players.map((player, index) => {
        const member = team[index]!;
        if (
          player.name &&
          getPlayerKey(player.name) !== getPlayerKey(member.player.name)
        )
          throw new ApiError(400, `${player.name} gehört nicht zum Team`);
        return { playerId: member.playerId, score: player.score };
      }),
    };
  });
};

const findLocationId = async (tx: Tx, location: LocationInput) => {
  if (!location.approx) {
    const place = findPlace(
      location,
      await tx.location.findMany({ where: { isFixed: true } }),
    );
    if (place) return place.id;
  }
  // Beim Ortsteil sind die Koordinaten gerundet, dort zaehlt nur der Name
  const { name, address, approx } = location;
  const sameName = await tx.location.findMany({
    where: { name, approx, isFixed: false, ...(approx ? { address } : {}) },
  });
  const existing = sameName.find(
    (other) => approx || getDistance(location, other) <= SAME_PLACE_METERS,
  );
  return (existing ?? (await tx.location.create({ data: location }))).id;
};

// Am Ort des Turniers bleibt das Feld leer: Zieht das Turnier um, ziehen seine Spiele mit
const getLocationId = async (tx: Tx, { location, stageId }: GameUpdate) => {
  if (!location) return null;
  const id = await findLocationId(tx, location);
  const stage = stageId
    ? await tx.stage.findUnique({
        where: { id: stageId },
        select: { competition: { select: { locationId: true } } },
      })
    : null;
  return stage?.competition.locationId === id ? null : id;
};

const checkEvents = (
  events: Pick<GameEvent, "side" | "position">[],
  sides: SideRow[],
) => {
  if (
    events.some(
      ({ side, position }) =>
        position !== null && !sides[side]?.players[position],
    )
  )
    throw new ApiError(400, "Die Würfe passen nicht zu den Spielern");
};

const toEventRows = (gameId: string, events: GameEvent[]) =>
  events.map(({ type, data, side, position, time }, seq) => ({
    gameId,
    seq,
    type,
    side,
    position,
    time,
    data: data as Prisma.InputJsonValue,
  }));

// Alles, was Eintragen und Bearbeiten gemeinsam haben: pruefen und in Zeilen uebersetzen
const prepare = async (
  tx: Tx,
  input: GameUpdate,
  gameId: string,
  viewer: Viewer,
) => {
  if (input.endedAt && input.playedAt && input.endedAt < input.playedAt)
    throw new ApiError(400, "Das Spiel endet vor seinem Beginn");
  const sides = input.stageId
    ? await getCompetitionSides(tx, input, input.stageId, gameId, viewer)
    : await getOpenSides(tx, input);
  const referee = input.referee
    ? await findPlayer(tx, input.referee)
    : undefined;
  return {
    sides,
    game: {
      stageId: input.stageId ?? null,
      matchupId: input.matchupId ?? null,
      playedAt: input.playedAt,
      endedAt: input.endedAt ?? null,
      locationId: await getLocationId(tx, input),
      refereeId: referee?.id ?? null,
      refereeName: referee ? null : input.referee || null,
      cupColors: input.cupColors,
    },
  };
};

const writeSides = async (tx: Tx, gameId: string, sides: SideRow[]) => {
  await tx.gameSide.createMany({
    data: sides.map(({ teamId, score }, side) => ({
      gameId,
      side,
      teamId,
      score,
    })),
  });
  await tx.gamePlayer.createMany({
    data: sides.flatMap(({ players }, side) =>
      players.map((player, position) => ({
        gameId,
        side,
        position,
        ...player,
      })),
    ),
  });
};

const getCompetitionId = async (tx: Tx, stageId: string | null | undefined) =>
  stageId
    ? (
        await tx.stage.findUnique({
          where: { id: stageId },
          select: { competitionId: true },
        })
      )?.competitionId
    : undefined;

export const createGame = (
  db: Db,
  { id = crypto.randomUUID(), ...input }: GameCreate,
  viewer: Viewer,
) =>
  db.$transaction(async (tx) => {
    // Die Sperre haelt dieselbe Anfrage auf, falls sie doppelt gleichzeitig ankommt
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 0))`;
    if (await tx.game.findUnique({ where: { id }, select: { id: true } }))
      return id;

    await withProgress(
      tx,
      [await getCompetitionId(tx, input.stageId)],
      async () => {
        const { game, sides } = await prepare(tx, input, id, viewer);
        checkEvents(input.events ?? [], sides);
        await tx.game.create({
          data: { id, ...game, createdById: viewer.user?.id },
        });
        await writeSides(tx, id, sides);
        if (input.events)
          await tx.gameEvent.createMany({
            data: toEventRows(id, input.events),
          });
        if (input.recording) {
          const { engineVersion, actions } = input.recording;
          await tx.gameRecording.create({
            data: {
              gameId: id,
              engineVersion,
              actions: actions as Prisma.InputJsonValue,
            },
          });
        }
      },
    );
    return id;
  });

export const updateGame = (
  db: Db,
  id: string,
  input: GameUpdate,
  viewer: Viewer,
) =>
  db.$transaction(async (tx) => {
    const existing = await tx.game.findUnique({
      where: { id },
      include: { events: true, stage: { include: { competition: true } } },
    });
    if (!existing || existing.deletedAt)
      throw new ApiError(404, "Dieses Spiel gibt es nicht");
    if (existing.stage?.competition.type === "tournament")
      requirePermission(viewer, "competition.manage");

    await withProgress(
      tx,
      [
        existing.stage?.competitionId,
        await getCompetitionId(tx, input.stageId),
      ],
      async () => {
        const { game, sides } = await prepare(tx, input, id, viewer);
        checkEvents(
          input.events ??
            (existing.events as Pick<GameEvent, "side" | "position">[]),
          sides,
        );
        await tx.game.update({ where: { id }, data: game });
        // Loescht die Spieler der Seiten mit
        await tx.gameSide.deleteMany({ where: { gameId: id } });
        await writeSides(tx, id, sides);
        if (input.events) {
          await tx.gameEvent.deleteMany({ where: { gameId: id } });
          await tx.gameEvent.createMany({
            data: toEventRows(id, input.events),
          });
          // Die rohen Eingaben gehoeren zu den alten Wuerfen
          await tx.gameRecording.deleteMany({ where: { gameId: id } });
        }
      },
    );
  });

export const setGameDeleted = (db: Db, id: string, isDeleted: boolean) =>
  db.$transaction(async (tx) => {
    const game = await tx.game.findUnique({
      where: { id },
      include: { stage: true, sides: true },
    });
    if (!game) throw new ApiError(404, "Dieses Spiel gibt es nicht");
    if (!!game.deletedAt === isDeleted) return;
    await withProgress(tx, [game.stage?.competitionId], async () => {
      // Inzwischen kann ein anderes Ergebnis eingetragen sein
      if (!isDeleted && game.stage)
        await checkIsOpen(
          tx,
          game.stage,
          game.matchupId,
          game.sides.map((side) => side.teamId!),
          id,
        );
      await tx.game.update({
        where: { id },
        data: { deletedAt: isDeleted ? new Date() : null },
      });
    });
  });
