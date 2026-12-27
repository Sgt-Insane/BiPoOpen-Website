import { createHash } from 'node:crypto';

export const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

// Verschiedene Schreibweisen derselben Person: falsch (kleingeschrieben) -> richtig
const PLAYER_ALIASES: Record<string, string> = {
    'luisa wienecke': 'Luisa Wieneke',
    'nina bieniek': 'Nina Bienek',
    'nina bienieek': 'Nina Bienek',
};

export const getPlayerName = (value: string) => PLAYER_ALIASES[normalize(value)] ?? value.trim().replace(/\s+/g, ' ');

// Gleicher Schluessel = dieselbe Person
export const getPlayerKey = (value: string) => normalize(getPlayerName(value));

export const toSlug = (value: string) => normalize(value)
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// Gleicher Schluessel = gleiche id (UUID Version 5): Ein neuer Import vergibt dieselben ids wie der letzte
export const stableId = (...key: (string | number)[]) => {
    const bytes = createHash('sha1').update(`bipoopen:${key.join(':')}`).digest().subarray(0, 16);
    bytes[6] = (bytes[6]! & 0x0f) | 0x50;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    const hex = bytes.toString('hex');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
};
