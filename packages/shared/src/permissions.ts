import { z } from "zod";

// Die API prueft immer ein Recht, nie eine Rolle. Neue Rollen brauchen so nur einen Eintrag in ROLES und ROLE_PERMISSIONS.
export const permissionSchema = z.enum([
  "game.create", // offene Spiele, Liga und Pokal eintragen
  "game.edit",
  "game.delete", // ausblenden, wiederherstellen und ausgeblendete Spiele sehen
  "shot.write", // Shots eintragen und abhaken
  "mile.write", // gelaufene nackte Meilen eintragen
  "registration.create", // Team zu einem Turnier anmelden
  "player.image", // Profilbilder aendern
  "player.manage", // Spieler umbenennen, zusammenfuehren und loeschen
  "competition.manage", // Turniere, Ligen und Pokale verwalten, Turnierergebnisse eintragen
  "place.manage", // Orte anlegen, umbenennen und zusammenfuehren
  "stream.start", // ein laufendes Spiel filmen und live uebertragen
  "account.manage", // Konten bestaetigen, sperren, loeschen, Rollen und Einmal-Passwoerter vergeben
  "developer.use", // Entwicklerbereich mit unfertigen Funktionen
]);
export type Permission = z.infer<typeof permissionSchema>;

export const roleSchema = z.enum(["superadmin", "admin", "crew", "developer"]);
export type Role = z.infer<typeof roleSchema>;

export const ROLES: Record<Role, { label: string; text: string }> = {
  superadmin: {
    label: "Super-Admin",
    text: "Alles, was ein Admin darf, dazu neue Konten bestätigen und Rollen vergeben",
  },
  admin: {
    label: "Admin",
    text: "Der ganze Admin-Bereich: Spiele, Turniere, Ligen, Spieler, Orte und Meilen",
  },
  crew: {
    label: "Crew",
    text: "Vertraute Leute aus dem Freundeskreis: Livestreams starten",
  },
  developer: {
    label: "Entwickler",
    text: "Entwicklerbereich mit unfertigen Funktionen",
  },
};

const GUEST_PERMISSIONS: Permission[] = [
  "game.create",
  "shot.write",
  "registration.create",
  "player.image",
];
const ADMIN_PERMISSIONS = permissionSchema.options.filter(
  (permission) =>
    permission !== "account.manage" && permission !== "developer.use",
);
const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  superadmin: [...ADMIN_PERMISSIONS, "account.manage"],
  admin: ADMIN_PERMISSIONS,
  crew: ["stream.start"],
  developer: ["developer.use"],
};

// Unbekannte Rollen aus der Datenbank fallen weg
export const parseRoles = (roles: string[]): Role[] =>
  roleSchema.options.filter((role) => roles.includes(role));

// Wer angemeldet ist, darf alles, was ein Gast darf
export const getPermissions = (roles: Role[]): Permission[] => [
  ...new Set([
    ...GUEST_PERMISSIONS,
    ...roles.flatMap((role) => ROLE_PERMISSIONS[role]),
  ]),
];

export const getRolesWith = (permission: Permission) =>
  roleSchema.options.filter((role) =>
    ROLE_PERMISSIONS[role].includes(permission),
  );
