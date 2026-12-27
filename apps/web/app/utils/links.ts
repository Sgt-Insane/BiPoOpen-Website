import type { Player } from '@bipo/shared';

export const getPlayerPath = ({ slug }: Pick<Player, 'slug'>) => `/Spieler/${slug}`;

// "weck-bipo-open-2026" -> "/2026", andere Turniere mit ihrem ganzen Namen
export const getTournamentPath = (slug: string) => `/${slug.replace(/^weck-bipo-open-(?=\d{4}$)/, '')}`;
// Alte Links stehen mit vollem Namen in der Adresse: "Weck BiPo Open 2026"
export const getTournamentSlug = (segment: string) => (/^\d{4}$/.test(segment) ? `weck-bipo-open-${segment}` : segment.toLowerCase().replaceAll(' ', '-'));
