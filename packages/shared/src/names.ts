export const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

// Verschiedene Schreibweisen derselben Person: falsch (kleingeschrieben) -> richtig
const PLAYER_ALIASES: Record<string, string> = {
    'luisa wienecke': 'Luisa Wieneke',
    'nina bieniek': 'Nina Bienek',
    'nina bienieek': 'Nina Bienek',
    'fabio riedel': 'Fabio Riedl',
    'rené manke': 'Rene Manke',
    'freddi reckhaus': 'Frederick Reckhaus',
    'frederik reckhaus': 'Frederick Reckhaus',
    'maya langer': 'Maja Langer',
    'jenni lemke': 'Jenni Lemke',
    'jenny lemke': 'Jenni Lemke',
    'jana wonnemann': 'Jana Wonnemann',
    'jerome scheihing': 'Jerome Scheihing',
    'luis israel': 'Luis Israel',
    'patrick funkenmeier': 'Patrick Funkenmeier',
};

export const getPlayerName = (value: string) => PLAYER_ALIASES[normalize(value)] ?? value.trim().replace(/\s+/g, ' ');

// Gleicher Schluessel = dieselbe Person
export const getPlayerKey = (value: string) => normalize(getPlayerName(value));

export const toSlug = (value: string) => normalize(value)
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
