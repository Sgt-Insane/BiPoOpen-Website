import type { Player } from '@bipo/shared';

export const getPlayerPath = ({ slug }: Pick<Player, 'slug'>) => `/Spieler/${slug}`;

// "weck-bipo-open-2026" -> "/2026", andere Turniere mit ihrem ganzen Namen
export const getTournamentPath = (slug: string) => `/${slug.replace(/^weck-bipo-open-(?=\d{4}$)/, '')}`;
// Alte Links stehen mit vollem Namen in der Adresse: "Weck BiPo Open 2026"
export const getTournamentSlug = (segment: string) => (/^\d{4}$/.test(segment) ? `weck-bipo-open-${segment}` : segment.toLowerCase().replaceAll(' ', '-'));

// Naechstes BiPo Open, bis es als Wettbewerb angelegt ist
export const NEXT_TOURNAMENT = { year: '2027', date: new Date(2027, 5, 26), startsAt: Date.UTC(2027, 5, 26, 12) };     // 14 Uhr deutscher Sommerzeit
