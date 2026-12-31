import { z } from "zod";
import { permissionSchema, roleSchema } from "./permissions";
import { playerSchema } from "./player";

export const MIN_PASSWORD_LENGTH = 8;
export const ONE_TIME_PASSWORD_DAYS = 7;

const emailSchema = z.string().trim().toLowerCase().max(200).pipe(z.email());
const newPasswordSchema = z.string().min(MIN_PASSWORD_LENGTH).max(200);
const playerNameSchema = z.string().trim().min(1).max(80);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
});
// "Wer bist du?": ein vorhandener Spieler oder ein neuer Name
export const playerChoiceSchema = z.union([
  z.object({ playerId: z.uuid() }),
  z.object({ name: playerNameSchema }),
]);
export type PlayerChoice = z.infer<typeof playerChoiceSchema>;

export const emailCheckSchema = z.object({ email: emailSchema });
export const registerSchema = z.object({
  email: emailSchema,
  password: newPasswordSchema,
  hasAcceptedPrivacy: z.literal(true),
  player: playerChoiceSchema,
});
// currentPassword fehlt nur nach der Anmeldung mit einem Einmal-Passwort
export const changePasswordSchema = z.object({
  currentPassword: z.string().max(200).optional(),
  password: newPasswordSchema,
});
export const changeEmailSchema = z.object({
  email: emailSchema,
  currentPassword: z.string().max(200),
});

// Wer gerade zugreift. user ist leer, solange niemand angemeldet ist
export const viewerSchema = z.object({
  user: z
    .object({
      id: z.uuid(),
      name: z.string().nullable(), // Name des Spielers, leer ohne Spieler
      email: z.string().nullable(),
      roles: z.array(roleSchema),
      player: playerSchema.nullable(), // leer bei einem neuen Namen, bis er bestaetigt ist
      isPending: z.boolean(), // ein Super-Admin hat den Spieler noch nicht bestaetigt
      hasOneTimePassword: z.boolean(), // muss erst ein eigenes festlegen, bis dahin gelten nur die Rechte eines Gasts
    })
    .nullable(),
  permissions: z.array(permissionSchema),
});
export type Viewer = z.infer<typeof viewerSchema>;

export const playerRequestSchema = z.object({
  userId: z.uuid(),
  email: z.string().nullable(),
  name: z.string(),
  player: playerSchema.nullable(), // null: wird beim Bestaetigen neu angelegt
  isTaken: z.boolean(), // der Spieler gehoert einem anderen Konto
  createdAt: z.date(),
});
export type PlayerRequest = z.infer<typeof playerRequestSchema>;

export const accountSchema = z.object({
  id: z.uuid(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  player: playerSchema.nullable(),
  roles: z.array(roleSchema),
  isPending: z.boolean(),
  isActive: z.boolean(),
  createdAt: z.date(),
});
export type Account = z.infer<typeof accountSchema>;
export const accountUpdateSchema = z.object({
  roles: z.array(roleSchema).optional(),
  isActive: z.boolean().optional(),
  playerId: z.null().optional(), // null: loest die Verknuepfung mit dem Spieler
});
