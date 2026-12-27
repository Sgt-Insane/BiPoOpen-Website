import { z } from 'zod';

// Die API prueft immer ein Recht, nie eine Rolle. Neue Rollen (#29) brauchen so nur einen Eintrag in ROLE_PERMISSIONS.
export const permissionSchema = z.enum([
    'game.create',          // offene Spiele, Liga und Pokal eintragen
    'game.edit',
    'game.delete',          // ausblenden, wiederherstellen und ausgeblendete Spiele sehen
    'tournament.manage',    // Turniere verwalten und ihre Ergebnisse eintragen
]);
export type Permission = z.infer<typeof permissionSchema>;

const ROLE_PERMISSIONS: Record<string, readonly Permission[]> = {
    guest: ['game.create'],                 // nicht angemeldet
    admin: permissionSchema.options,
};

// Wer angemeldet ist, darf alles, was ein Gast darf. Unbekannte Rollen geben keine Rechte.
export const getPermissions = (roles: string[]): Permission[] =>
    [...new Set(['guest', ...roles].flatMap(role => (Object.hasOwn(ROLE_PERMISSIONS, role) ? ROLE_PERMISSIONS[role]! : [])))];
