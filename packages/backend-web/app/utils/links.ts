import type { Player } from '@bipo/shared';

export const getPlayerPath = ({ slug }: Pick<Player, 'slug'>) => `/Spieler/${slug}`;

// "weck-bipo-open-2026" -> "/2026"
export const getTournamentPath = (slug: string) => `/${/\d{4}$/.exec(slug)?.[0] ?? slug}`;

// Naechstes BiPo Open, bis es als Wettbewerb angelegt ist
export const NEXT_TOURNAMENT = { year: '2027', date: new Date(2027, 5, 26) };
