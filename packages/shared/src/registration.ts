import { z } from "zod";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "./mediaFile";

// Anmeldung eines Teams zu einem Turnier. Erst wenn der Admin sie annimmt, wird daraus ein Team
const nameSchema = z.string().trim().min(1).max(80);
export const registrationCreateSchema = z.object({
  teamName: nameSchema,
  player1: nameSchema,
  player2: nameSchema,
  logo: z
    .file()
    .max(MAX_IMAGE_BYTES)
    .mime(IMAGE_TYPES as [z.core.util.MimeTypes])
    .optional(),
});
export const registrationSchema = z.object({
  id: z.uuid(),
  teamName: z.string(),
  players: z.array(z.string()),
  logoId: z.uuid().nullable(),
  createdAt: z.date(),
});
export type Registration = z.infer<typeof registrationSchema>;
export type RegistrationCreate = z.infer<typeof registrationCreateSchema>;
