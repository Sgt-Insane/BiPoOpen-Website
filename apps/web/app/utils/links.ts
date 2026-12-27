import type { Player } from '@bipo/shared';

export { getLivePath, getPlayerPath, getTournamentPath } from '@bipo/shared';

// Alte Links stehen mit vollem Namen in der Adresse: "Weck BiPo Open 2026"
export const getTournamentSlug = (segment: string) => (/^\d{4}$/.test(segment) ? `weck-bipo-open-${segment}` : segment.toLowerCase().replaceAll(' ', '-'));
