import { z } from "zod";
import { competitionTypeSchema, stageTypeSchema } from "./competition";
import { dateTimeSchema } from "./date";
import { gameEventSchema } from "./gameEvent";
import { locationInputSchema, locationSchema } from "./location";
import { playerSchema } from "./player";

const MAX_PLAYERS_PER_SIDE = 10;

const scoreSchema = z.number().min(0).max(100);
// Von Hand gibt es ganze und halbe Treffer. Der Knecht teilt Becher, die sich der Gegner selbst abraeumt, auf alle auf: im Team zu dritt in Drittel
const isHandScore = (score: number | null) =>
  score === null || score % 0.5 === 0;
const roundScore = (score: number) => Math.round(score * 1000) / 1000;

const pair = <T extends z.ZodType>(side: T) => z.tuple([side, side]);

// ─── Eintragen und Bearbeiten ───

const gamePlayerInputSchema = z.object({
  // Bei Spielen eines Wettbewerbs darf der Name fehlen, dann gilt der Platz im Team. Sonst leer = nicht eingetragen
  name: z.string().trim().max(80).default(""),
  score: scoreSchema.nullable(), // null: Treffer je Spieler nicht erfasst
});

const gameSideInputSchema = z
  .object({
    teamId: z.uuid().nullish(), // nur bei Spielen eines Wettbewerbs
    score: scoreSchema,
    players: z.array(gamePlayerInputSchema).min(1).max(MAX_PLAYERS_PER_SIDE),
  })
  .refine(
    ({ score, players }) =>
      players.some((player) => player.score === null) ||
      roundScore(players.reduce((sum, player) => sum + player.score!, 0)) ===
        score,
    {
      message: "Der Endstand passt nicht zu den Treffern der Spieler",
      path: ["score"],
    },
  );

const gameFields = z.object({
  stageId: z.uuid().nullish(), // leer: offenes Spiel
  matchupId: z.uuid().nullish(),
  playedAt: dateTimeSchema.nullable(),
  endedAt: dateTimeSchema.nullish(),
  location: locationInputSchema.nullish(),
  referee: z.string().trim().max(80).nullish(),
  cupColors: z
    .array(z.string().regex(/^#[0-9a-f]{6}$/i))
    .max(2)
    .default([]),
  sides: pair(gameSideInputSchema),
  // Ohne Angabe bleiben beim Bearbeiten die gespeicherten Wuerfe erhalten
  events: z.array(gameEventSchema).max(2000).optional(),
});

// Beim Bearbeiten kommen gespeicherte Drittel unveraendert zurueck
export const gameUpdateSchema = gameFields;

export const gameCreateSchema = gameFields
  .extend({
    // Vergibt das Handy: Kommt dieselbe Anfrage nach einem Funkloch nochmal an, entsteht kein zweites Spiel
    id: z.uuid().optional(),
    playedAt: dateTimeSchema,
    recording: z
      .object({
        engineVersion: z.number().int(),
        actions: z.array(z.unknown()).max(5000),
      })
      .optional(),
  })
  .refine(
    ({ sides, events }) =>
      !!events?.length ||
      sides.every(
        ({ score, players }) =>
          isHandScore(score) &&
          players.every((player) => isHandScore(player.score)),
      ),
    { message: "Es gibt nur ganze und halbe Treffer", path: ["sides"] },
  );

export type GameCreate = z.infer<typeof gameCreateSchema>;
export type GameUpdate = z.infer<typeof gameUpdateSchema>;

// ─── Lesen ───

const gameSideSchema = z.object({
  team: z
    .object({
      id: z.uuid(),
      name: z.string(),
      shortName: z.string().nullable(),
      logoId: z.uuid().nullable(),
    })
    .nullable(),
  score: z.number(),
  players: z.array(
    z.object({ player: playerSchema.nullable(), score: z.number().nullable() }),
  ),
});

export const gameSchema = z.object({
  id: z.uuid(),
  competition: z
    .object({
      id: z.uuid(),
      type: competitionTypeSchema,
      name: z.string(),
      slug: z.string(),
      startsAt: z.date().nullable(),
      isRanked: z.boolean(),
    })
    .nullable(),
  stage: z
    .object({ id: z.uuid(), type: stageTypeSchema, name: z.string() })
    .nullable(),
  matchupId: z.uuid().nullable(),
  playedAt: z.date().nullable(), // leer: Es gilt der Beginn des Turniers
  endedAt: z.date().nullable(),
  location: locationSchema.nullable(),
  referee: z.string().nullable(),
  cupColors: z.array(z.string()),
  sides: pair(gameSideSchema),
  hasEvents: z.boolean(),
  hasVideo: z.boolean().optional(), // Highlight-Video, fehlt bei laufenden Spielen
  // Elo je Seite in der Reihenfolge der Spieler, Stand nach dem Spiel. null = nicht gewertet
  elo: pair(
    z.array(
      z.object({ playerId: z.uuid(), rating: z.number(), delta: z.number() }),
    ),
  ).nullable(),
  deletedAt: z.date().nullable(),
});

export const gameDetailSchema = gameSchema.extend({
  events: z.array(gameEventSchema),
});

export const gameQuerySchema = z.object({
  kind: z.enum(["open", "tournament", "league", "cup"]).optional(),
  withoutTournaments: z.stringbool().optional(),
  onlyRanked: z.stringbool().optional(), // nur Spiele, die fuer Profile und Elo zaehlen
  competitionId: z.uuid().optional(),
  playerId: z.uuid().optional(),
  locationId: z.uuid().optional(),
  ids: z
    .preprocess(
      (value) => (typeof value === "string" ? value.split(",") : value),
      z.array(z.uuid()).max(200),
    )
    .optional(),
  search: z.string().trim().max(80).optional(), // Name eines Spielers oder Teams
  deleted: z.stringbool().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export const gameListSchema = z.object({
  games: z.array(gameSchema),
  total: z.number(),
});

export type Game = z.infer<typeof gameSchema>;
export type GameDetail = z.infer<typeof gameDetailSchema>;
export type GameQuery = z.infer<typeof gameQuerySchema>;

// Spielart auf dem Chip: Spielkarten der Webseite und Ergebniskarte im Push
const GAME_TYPE_LABELS = {
  open: "Offenes Spiel",
  league: "Liga",
  cup: "Cup",
  tournament: "Turnier",
};
export const getGameType = ({ competition }: Pick<Game, "competition">) => {
  const type: keyof typeof GAME_TYPE_LABELS = competition?.type ?? "open";
  return {
    type,
    label: competition?.slug.includes("bipo-open")
      ? "BiPo Open"
      : GAME_TYPE_LABELS[type],
  };
};
