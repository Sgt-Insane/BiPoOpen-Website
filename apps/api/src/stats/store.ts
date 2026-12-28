import {
  computeElo,
  toSlug,
  tournamentSettingsSchema,
  type EloEntry,
  type GameEvent,
  type Pair,
  type Player,
  type StatGame,
} from "@bipo/shared";
import type { Db, Prisma } from "@bipo/db";
import { listCompetitionDetails } from "../competitions/service";
import { listPlayers } from "../players/service";

export type GameElo = Pair<
  { playerId: string; rating: number; delta: number }[]
>;

// Faengt Aenderungen ab, die nicht ueber die API kommen (Import, Eingriff in die Datenbank)
const MAX_AGE_MS = 5 * 60 * 1000;

const KIND_ORDER: StatGame["kind"][] = ["open", "league", "cup", "tournament"];

export const loadGames = async (
  db: Prisma.TransactionClient,
  where: Prisma.GameWhereInput = {},
): Promise<StatGame[]> => {
  const rows = await db.game.findMany({
    where: { ...where, deletedAt: null },
    select: {
      id: true,
      stageId: true,
      matchupId: true,
      locationId: true,
      playedAt: true,
      endedAt: true,
      stage: {
        select: {
          position: true,
          competition: {
            select: {
              id: true,
              type: true,
              startsAt: true,
              locationId: true,
              isRanked: true,
              settings: true,
            },
          },
        },
      },
      matchup: { select: { position: true } },
      recording: { select: { engineVersion: true } },
      sides: {
        orderBy: { side: "asc" },
        select: {
          teamId: true,
          score: true,
          players: {
            orderBy: { position: "asc" },
            select: { playerId: true, score: true },
          },
        },
      },
    },
  });
  return rows
    .map((row) => {
      const competition = row.stage?.competition;
      const settings =
        competition?.type === "tournament"
          ? tournamentSettingsSchema.parse(competition.settings)
          : null;
      const kind: StatGame["kind"] = competition?.type ?? "open";
      const game: StatGame = {
        id: row.id,
        kind,
        competitionId: competition?.id ?? null,
        stageId: row.stageId,
        matchupId: row.matchupId,
        locationId: row.locationId ?? competition?.locationId ?? null,
        time: (row.playedAt ?? competition?.startsAt)?.getTime() ?? 0,
        durationMinutes:
          row.playedAt && row.endedAt
            ? (row.endedAt.getTime() - row.playedAt.getTime()) / 60_000
            : null,
        isRanked: competition?.isRanked ?? true,
        hasScores: settings?.hasScores ?? true,
        hasPlayerHits: settings?.trackPlayerShots ?? true,
        knechtRules: row.recording?.engineVersion,
        sides: row.sides.map(({ teamId, score, players }) => ({
          teamId,
          score,
          players: players.map((player) => ({
            id: player.playerId,
            hits: player.score ?? 0,
          })),
        })) as StatGame["sides"],
      };
      // Turnierspiele haben alle dieselbe Zeit, dort entscheidet der Ablauf des Turniers
      return {
        game,
        order: [
          game.time,
          KIND_ORDER.indexOf(kind),
          row.stage?.position ?? 0,
          row.matchup?.position ?? 0,
        ],
      };
    })
    .sort((a, b) => {
      const index = a.order.findIndex(
        (value, position) => value !== b.order[position],
      );
      return index < 0
        ? a.game.id.localeCompare(b.game.id)
        : a.order[index]! - b.order[index]!;
    })
    .map(({ game }) => game);
};

// Wuerfe aller Spiele mit dem Knecht. Geprueft wurden sie beim Speichern
const loadEvents = async (db: Db) => {
  const events = new Map<string, GameEvent[]>();
  for (const { gameId, ...event } of await db.gameEvent.findMany({
    where: { game: { deletedAt: null } },
    omit: { seq: true },
    orderBy: [{ gameId: "asc" }, { seq: "asc" }],
  })) {
    if (!events.has(gameId)) events.set(gameId, []);
    events.get(gameId)!.push(event as GameEvent);
  }
  return events;
};

const getGameElo = (games: StatGame[], elo: Map<string, EloEntry>) => {
  const points = new Map<
    string,
    Map<string, { rating: number; delta: number }>
  >();
  for (const [playerId, entry] of elo)
    for (const { gameId, rating, delta } of entry.points) {
      if (!points.has(gameId)) points.set(gameId, new Map());
      points.get(gameId)!.set(playerId, { rating, delta });
    }
  return new Map(
    games.flatMap(({ id, sides }) => {
      const changes = points.get(id);
      if (!changes) return [];
      return [
        [
          id,
          sides.map((side) =>
            side.players.flatMap(({ id: playerId }) => {
              const change = playerId && changes.get(playerId);
              return change ? [{ playerId, ...change }] : [];
            }),
          ) as GameElo,
        ] as const,
      ];
    }),
  );
};

const load = async (db: Db) => {
  const [games, events, players, competitions, aliases, locations, mileRuns] =
    await Promise.all([
      loadGames(db),
      loadEvents(db),
      listPlayers(db),
      listCompetitionDetails(db),
      db.playerAlias.findMany(),
      db.location.findMany(),
      db.mileRun.findMany({
        orderBy: [{ completedAt: "desc" }, { id: "desc" }],
      }),
    ]);
  const playerElo = computeElo(games, "players");
  const gameCounts = new Map<string, number>();
  for (const { isRanked, sides } of games)
    if (isRanked)
      for (const id of new Set(
        sides.flatMap((side) =>
          side.players.flatMap((player) => player.id ?? []),
        ),
      ))
        gameCounts.set(id, (gameCounts.get(id) ?? 0) + 1);
  return {
    games,
    events,
    players: new Map<string, Player>(
      players.map((player) => [player.id, player]),
    ),
    aliases: new Map(
      aliases.map(({ key, playerId }) => [toSlug(key), playerId]),
    ),
    competitions,
    locations,
    mileRuns,
    playerElo,
    teamElo: computeElo(games, "teams"),
    gameElo: getGameElo(games, playerElo),
    gameCounts,
  };
};

export type StatsData = Awaited<ReturnType<typeof load>>;

// Haelt alle Spiele mit fertig berechnetem Elo im Arbeitsspeicher. Wer Spiele, Spieler oder Wettbewerbe aendert, ruft danach invalidate() auf.
export const createStats = (db: Db) => {
  let current: { data: Promise<StatsData>; loadedAt: number } | null = null;
  return {
    get: (): Promise<StatsData> => {
      if (current && Date.now() - current.loadedAt < MAX_AGE_MS)
        return current.data;
      const entry = { data: load(db), loadedAt: Date.now() };
      current = entry;
      // Ein Fehler darf nicht im Speicher bleiben
      entry.data.catch(() => {
        if (current === entry) current = null;
      });
      return entry.data;
    },
    invalidate: () => {
      current = null;
    },
  };
};

export type Stats = ReturnType<typeof createStats>;
