import { z } from "zod";
import { gameSchema } from "./game";

// Highlight-Videos: Das Kamera-Handy schickt waehrend des Livestreams kurze Stuecke, der Worker schneidet daraus das Video

export const MAX_PIECE_BYTES = 9_500_000; // nginx nimmt hoechstens 10 MB an
export const MAX_PIECES = 200; // je Spiel, normal sind 15 bis 40

const time = z.coerce.number().int().min(0);
export const videoPieceSchema = z
  .object({
    video: z.file().max(MAX_PIECE_BYTES),
    // Serverzeit bei Beginn und Ende der Aufnahme
    startedAt: time,
    endedAt: time,
    cameraId: z.uuid(), // nur Stuecke derselben Kamera lassen sich aneinanderhaengen
    leftSide: z.enum(["0", "1"]), // Team links im Bild. Text, weil es als Formular kommt
  })
  .refine(
    ({ startedAt, endedAt }) =>
      endedAt > startedAt && endedAt - startedAt <= 60_000,
    "Das Stück hat keine gültige Länge",
  );

export const gameVideoSchema = z.object({
  game: gameSchema,
  seconds: z.number(),
  bytes: z.number(),
  isHidden: z.boolean(),
  createdAt: z.date(),
});
export type GameVideo = z.infer<typeof gameVideoSchema>;

export const getVideoUrl = (gameId: string) => `/api/games/${gameId}/video`;
export const getPosterUrl = (gameId: string) => `${getVideoUrl(gameId)}/poster`;
