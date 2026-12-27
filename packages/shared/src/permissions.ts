import { z } from 'zod';

// Die API prueft immer ein Recht, nie eine Rolle. Neue Rollen (#29) brauchen so nur einen Eintrag in ROLE_PERMISSIONS.
export const permissionSchema = z.enum([
    'game.create',          // offene Spiele, Liga und Pokal eintragen
    'game.edit',
    'game.delete',          // ausblenden, wiederherstellen und ausgeblendete Spiele sehen
    'shot.write',           // Shots eintragen und abhaken
    'mile.write',           // gelaufene nackte Meilen eintragen
    'registration.create',  // Team zu einem Turnier anmelden
    'player.image',         // Profilbilder aendern
    'player.manage',        // Spieler umbenennen, zusammenfuehren und loeschen
    'competition.manage',   // Turniere, Ligen und Pokale verwalten, Turnierergebnisse eintragen
    'place.manage',         // Orte anlegen, umbenennen und zusammenfuehren
]);
export type Permission = z.infer<typeof permissionSchema>;

const ROLE_PERMISSIONS: Record<string, readonly Permission[]> = {
    guest: ['game.create', 'shot.write', 'registration.create', 'player.image'],       // nicht angemeldet, wie auf der alten Seite
    admin: permissionSchema.options,
};

// Wer angemeldet ist, darf alles, was ein Gast darf. Unbekannte Rollen geben keine Rechte.
export const getPermissions = (roles: string[]): Permission[] =>
    [...new Set(['guest', ...roles].flatMap(role => (Object.hasOwn(ROLE_PERMISSIONS, role) ? ROLE_PERMISSIONS[role]! : [])))];
