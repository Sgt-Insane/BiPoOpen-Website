import { z } from "zod";
import { gameCreateSchema } from "./game";

// Lobby vor einem Spiel mit mehreren Handys: Handys stossen an oder geben die PIN ein. Sind alle bereit,
// legt der Server das Live-Spiel an und jedes Handy tritt dort als sein Spieler bei

export const MAX_LOBBY_SIDE = 3;
// Kennung dieses Handys. Wer sie hat, handelt fuer den Spieler: Die anderen in der Lobby sehen sie nie
export const LOBBY_DEVICE_HEADER = "x-device-id";
export const lobbyDeviceSchema = z.string().min(16).max(64);

export const lobbyCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "Diese PIN gibt es nicht");
export const lobbyNameSchema = z.object({
  name: z.string().trim().min(1).max(60),
});
export const lobbyGuestSchema = lobbyNameSchema.extend({
  side: z.union([z.literal(0), z.literal(1)]),
});
// location: Zaehlt nur vom Handy, das die Lobby eroeffnet hat
export const lobbyReadySchema = z.object({
  isReady: z.boolean(),
  location: gameCreateSchema.shape.location,
});

export const lobbyKindSchema = z.enum(["open", "league", "cup"]);
export type LobbyKind = z.infer<typeof lobbyKindSchema>;

export const lobbySchema = z.object({
  code: z.string(),
  version: z.number(),
  players: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      imageId: z.uuid().nullable(),
      side: z.union([z.literal(0), z.literal(1)]),
      hasPhone: z.boolean(), // false: ein anderes Handy traegt fuer ihn ein
      isReady: z.boolean(),
    }),
  ),
  myId: z.uuid().nullable(), // null: nicht dabei, das Spiel laeuft schon
  isHost: z.boolean(),
  kind: lobbyKindSchema,
  // Was diese Spieler gerade spielen koennen, immer mindestens offen
  options: z.array(
    z.object({ kind: lobbyKindSchema, title: z.string(), detail: z.string() }),
  ),
  // Das Spiel laeuft: Code zum Beitreten und wofuer dieses Handy eintraegt
  live: z
    .object({
      id: z.uuid(),
      code: z.string(),
      side: z.number().nullable(),
      position: z.number().nullable(),
    })
    .nullable(),
});
export type Lobby = z.infer<typeof lobbySchema>;
