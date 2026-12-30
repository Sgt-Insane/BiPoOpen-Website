import { z } from "zod";
import { dateTimeSchema } from "../date";
import { gameCreateSchema, gameSchema, type GameDetail } from "../game";
import {
  airballSideSchema,
  edgeSchema,
  spotSchema,
  timingSchema,
  touchesSchema,
  type GameEvent,
} from "../gameEvent";
import {
  getFinalPlayerPoints,
  getKnechtConfig,
  getTeamPoints,
  KNECHT_RULES,
  replay,
  type KnechtAction,
  type KnechtState,
} from "./engine";

// Laufendes Spiel mit dem BiPo Knecht. Uebertragen werden nur die Aktionen, den Spielstand rechnet jedes Geraet selbst aus

const teamIndex = z.union([z.literal(0), z.literal(1)]);
const position = z.number().int().min(0).max(9);
const cup = z.number().int().min(0).max(9);
const cups = z.array(cup).max(10);
const stamp = {
  time: z.number().int().min(0),
  clock: z.enum(["server", "local"]).optional(),
};

// Was der Ball beruehrt hat und wie lange er in der Hand war, nur Statistik
const ballPath = {
  spot: spotSchema.optional(),
  edge: edgeSchema.optional(),
  touches: touchesSchema.optional(),
};
const timing = timingSchema.optional();

export const knechtActionSchema: z.ZodType<KnechtAction> = z.discriminatedUnion(
  "type",
  [
    z.strictObject({
      type: z.literal("throw"),
      player: position,
      outcome: z.enum(["hit", "miss", "airball"]),
      cup: cup.optional(),
      bouncer: z.boolean().optional(),
      extraCups: cups.optional(),
      ...stamp,
      side: airballSideSchema.optional(),
      offTable: z.literal(true).optional(),
      ...ballPath,
      timing,
    }),
    z.strictObject({
      type: z.literal("trickshot"),
      player: position,
      catcher: position,
      ...stamp,
      ...ballPath,
      timing,
    }),
    z.strictObject({ type: z.literal("reRack"), ...stamp }),
    z.strictObject({ type: z.literal("turnStart"), ...stamp }),
    z.strictObject({
      type: z.literal("elbow"),
      team: teamIndex,
      player: position,
      cups,
      ...stamp,
      card: z.enum(["yellow", "red"]).optional(),
      reason: z.string().max(80).optional(),
    }),
    z.strictObject({
      type: z.literal("deathcup"),
      player: position,
      ...stamp,
      timing,
    }),
    z.strictObject({
      type: z.literal("ownCup"),
      team: teamIndex,
      player: position,
      cups,
      ...stamp,
    }),
  ],
);

// Wofuer ein Geraet eintraegt, siehe devices.ts
export const liveBindingSchema = z
  .object({ side: teamIndex.nullable(), position: position.nullable() })
  .refine(
    ({ side, position }) => side !== null || position === null,
    "Ein Platz braucht eine Seite",
  );
const deviceNameSchema = z
  .string()
  .trim()
  .max(60)
  .transform((name) => name || null)
  .nullable();
export const liveDeviceInputSchema = z.object({
  name: deviceNameSchema,
  binding: liveBindingSchema,
});

export const MAX_LIVE_ACTIONS = 600;
const liveStateSchema = z.object({
  rules: z.number().int().min(1).max(100).optional(), // Regelversion (KNECHT_RULES), legt der Beginn fest. leer: alte Reihenfolge
  startSide: teamIndex.nullable(), // null: vor dem Anwurf
  startedAt: dateTimeSchema.nullable(),
  cupColors: gameCreateSchema.shape.cupColors,
  actions: z.array(knechtActionSchema).max(MAX_LIVE_ACTIONS),
  isPaused: z.boolean(),
  pausedBy: deviceNameSchema,
  readyDeviceIds: z.array(z.uuid()).max(20), // wer nach der Pause wieder bereit ist
});
export type LiveState = z.infer<typeof liveStateSchema>;
export const createLiveState = (cupColors: string[] = []): LiveState => ({
  rules: KNECHT_RULES,
  startSide: null,
  startedAt: null,
  cupColors,
  actions: [],
  isPaused: false,
  pausedBy: null,
  readyDeviceIds: [],
});

const liveSideInputSchema = z.object({
  teamId: z.uuid().nullish(),
  players: z
    .array(z.object({ name: z.string().trim().min(1).max(80) }))
    .min(1)
    .max(10),
});
export const liveCreateSchema = z.object({
  stageId: z.uuid().nullish(),
  matchupId: z.uuid().nullish(),
  location: gameCreateSchema.shape.location,
  sides: z.tuple([liveSideInputSchema, liveSideInputSchema]),
  state: liveStateSchema,
  device: liveDeviceInputSchema,
});
export type LiveCreate = z.infer<typeof liveCreateSchema>;

// version: Stand, auf dem die Aenderung aufbaut
export const liveSyncSchema = z.object({
  version: z.number().int().min(0),
  state: liveStateSchema,
});
export const LIVE_TOKEN_HEADER = "x-live-token";
// Eine PIN fuer Lobby und laufendes Spiel
export const pinSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "Diese PIN gibt es nicht");

export const liveGameSchema = z.object({
  // Dieselbe Kennung bekommt spaeter das eingetragene Spiel, der Link bleibt also gueltig
  id: z.uuid(),
  game: gameSchema, // Teams, Spieler und Ort. Noch ohne Ergebnis
  state: liveStateSchema,
  version: z.number(),
  status: z.enum(["live", "saving", "done", "aborted"]),
  devices: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().nullable(),
      side: teamIndex.nullable(),
      position: z.number().nullable(),
      joinedAt: z.date(),
    }),
  ),
  savingDeviceId: z.uuid().nullable(),
  endedBy: z.string().nullable(),
  nextId: z.uuid().nullable(), // Revanche: In diesem Spiel geht es weiter
  // Live-Video eines Kamera-Handys
  stream: z
    .object({
      id: z.uuid(),
      hasAudio: z.boolean(),
      viewerCount: z.number(),
      // Team links im Bild, danach richtet sich das Spielfeld. null: vom Tischende gefilmt
      leftSide: teamIndex.nullable(),
      // null: Das Kamera-Handy hat kein Profil und ist nicht angemeldet
      streamer: z
        .object({ name: z.string(), imageId: z.uuid().nullable() })
        .nullable(),
    })
    .nullable(),
  updatedAt: z.date(),
});
export type LiveGame = z.infer<typeof liveGameSchema>;

export const streamSideSchema = z.object({ leftSide: teamIndex.nullable() });
// name: wer laut Profil auf dem Kamera-Handy spielt
export const streamStartSchema = streamSideSchema.partial().extend({
  hasAudio: z.boolean(),
  name: z.string().trim().min(1).max(60).nullish(),
});
// So viele Zuschauer sind gerade mit dem Kamera-Handy verbunden
export const streamViewersSchema = z.object({
  viewerCount: z.number().int().min(0).max(100),
});

// Verbindungsaufbau fuer das Live-Video (WebRTC)
export const streamDescriptionSchema = z.string().startsWith("v=0").max(20_000);

// ─── Vom Spielstand zum Spiel der Webseite ───

export const getGameEvents = ({ turns, markers }: KnechtState): GameEvent[] => {
  const toMarker = ({
    kind,
    teamIndex,
    time,
  }: KnechtState["markers"][number]) =>
    ({
      type: kind,
      data: {},
      side: teamIndex,
      position: null,
      time: new Date(time),
    }) as GameEvent;
  return [
    ...turns.flatMap(
      ({ type, data, teamIndex, playerIndex, time, timing }, index) => [
        // Eine Markierung steht vor dem Wurf mit diesem Index
        ...markers
          .filter(({ afterTurnIndex }) => afterTurnIndex === index)
          .map(toMarker),
        {
          type,
          data: timing ? { ...data, timing } : data,
          side: teamIndex,
          position: playerIndex,
          time: new Date(time),
        } as GameEvent,
      ],
    ),
    ...markers
      .filter(({ afterTurnIndex }) => afterTurnIndex >= turns.length)
      .map(toMarker),
  ];
};

export const replayLiveGame = ({
  game,
  state,
}: Pick<LiveGame, "game" | "state">) =>
  replay(
    getKnechtConfig(game.sides, state.startSide, state.rules),
    state.actions,
  ).state;

export const toGameDetail = (
  { game, state }: Pick<LiveGame, "game" | "state">,
  knecht: KnechtState,
): GameDetail => {
  const scores = getTeamPoints(knecht);
  const points = getFinalPlayerPoints(knecht);
  const events = getGameEvents(knecht);
  const lastTime = knecht.turns.at(-1)?.time;
  return {
    ...game,
    cupColors: state.cupColors,
    playedAt: state.startedAt ?? game.playedAt,
    hasEvents: events.length > 0,
    events,
    endedAt: knecht.status === "over" && lastTime ? new Date(lastTime) : null,
    sides: game.sides.map((side, index) => ({
      ...side,
      score: scores[index as 0 | 1],
      players: side.players.map(({ player }, position) => ({
        player,
        score: points[index]![position]!,
      })),
    })) as GameDetail["sides"],
  };
};
