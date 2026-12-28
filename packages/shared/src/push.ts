import { z } from "zod";
import { playerSchema } from "./player";

// Benachrichtigungen aufs Handy. Einstellungen gelten je Geraet, nicht je Person
export const PUSH_SETTINGS_PATH = "/Benachrichtigungen";
// Das eintragende Geraet nennt sich selbst: Es bekommt keine Nachricht ueber sein eigenes Ergebnis
export const PUSH_ENDPOINT_HEADER = "x-push-endpoint";

const gameMode = z.enum(["off", "all", "followed"]); // followed: nur Spiele von gefolgten Spielern
export type PushMode = z.infer<typeof gameMode>;
export const pushPreferencesSchema = z.object({
  openGames: gameMode,
  leagueGames: gameMode, // Liga und Pokal
  tournamentResults: gameMode,
  liveGames: gameMode,
  livestreams: gameMode,
  appUpdates: gameMode.exclude(["followed"]), // Neuigkeiten und Wrapped, ohne Bezug zu Spielern
});
export type PushPreferences = z.infer<typeof pushPreferencesSchema>;
export type PushCategory = keyof PushPreferences;
export const PUSH_GAME_CATEGORIES = [
  "openGames",
  "leagueGames",
  "tournamentResults",
  "liveGames",
  "livestreams",
] as const;
export const DEFAULT_PUSH_PREFERENCES: PushPreferences = {
  openGames: "all",
  leagueGames: "all",
  tournamentResults: "all",
  // Erst auf Wunsch, sonst kaemen zu jedem Spiel zwei Nachrichten
  liveGames: "off",
  livestreams: "off",
  appUpdates: "all",
};
export const MAX_FOLLOWED_PLAYERS = 50;

// Nur echte Push-Dienste: Der Server schickt an diese Adresse, sie darf also nicht frei waehlbar sein
const PUSH_HOSTS = [
  "googleapis.com",
  "google.com",
  "push.services.mozilla.com",
  "push.apple.com",
  "notify.windows.com",
];
const isPushService = (address: string) => {
  if (!URL.canParse(address)) return false;
  const { protocol, hostname, port } = new URL(address);
  return (
    protocol === "https:" &&
    !port &&
    PUSH_HOSTS.some(
      (host) => hostname === host || hostname.endsWith(`.${host}`),
    )
  );
};
const endpointSchema = z
  .string()
  .max(2000)
  .refine(isPushService, "Diesen Push-Dienst kennen wir nicht");
const keySchema = z
  .string()
  .max(200)
  .regex(/^[\w-]+=*$/);

export const pushSubscribeSchema = z.object({
  subscription: z.object({
    endpoint: endpointSchema,
    keys: z.object({ p256dh: keySchema, auth: keySchema }),
  }),
  // Ohne Angabe bleiben die gespeicherten Einstellungen, ein neues Geraet bekommt alles
  settings: z
    .object({
      preferences: pushPreferencesSchema,
      followedPlayerIds: z.array(z.uuid()).max(MAX_FOLLOWED_PLAYERS),
    })
    .optional(),
});
export type PushSubscribe = z.infer<typeof pushSubscribeSchema>;
export const pushEndpointSchema = z.object({ endpoint: endpointSchema });
export const pushKeySchema = z.object({ publicKey: z.string().nullable() });
export const pushSettingsSchema = z.object({
  preferences: pushPreferencesSchema,
  followedPlayers: z.array(playerSchema),
});
export type PushSettings = z.infer<typeof pushSettingsSchema>;

// Inhalt einer Nachricht, angezeigt von apps/web/public/sw.js. Bis zu zwei Knoepfe (nicht auf dem iPhone)
export type PushMessage = {
  title: string;
  body: string;
  url: string;
  image?: string; // grosses Bild, nur Android und Desktop
  tag: string; // gleiche tag ersetzt die alte Nachricht
  actions?: { action: string; title: string; url: string }[];
};
