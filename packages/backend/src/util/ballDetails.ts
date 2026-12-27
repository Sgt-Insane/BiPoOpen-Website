// Angaben des BiPo Knecht zum Ballweg (Landestelle, Kante, Seite eines Airballs, vom Tisch gefallen) und zur Zugzeit. Nur Statistik, aendern nie den Spielstand.
// Ungueltige Angaben fallen weg, der Wurf selbst bleibt. Gueltige bleiben unveraendert (dasselbe Objekt): die Handys
// vergleichen ihren Stand mit dem des Servers.

const EDGE_SIDES = ['vorne', 'vorne-rechts', 'rechts', 'hinten-rechts', 'hinten', 'hinten-links', 'links', 'vorne-links'];
const EDGE_KEYS = ['cup', 'side', 'angle', 'double', 'second', 'contacts', 'count', 'spinOut'];
const MAX_CONTACTS = 20;
const MAX_DISTANCE = 100;       // Becherdurchmesser, weit mehr als ein Tisch

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const hasOnly = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every(key => keys.includes(key));
const isNumber = (value: unknown, max: number): value is number => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= max;
const isCup = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 10;
const isOptional = (value: unknown, check: (value: unknown) => boolean) => value === undefined || value === null || check(value);
const isFlag = (value: unknown) => typeof value === 'boolean';
const isAngle = (value: unknown) => isNumber(value, 360);

export const isValidSpot = (value: unknown) =>
    isObject(value) && hasOnly(value, ['x', 'y']) && isNumber(value.x, MAX_DISTANCE) && isNumber(value.y, MAX_DISTANCE);

const isContact = (value: unknown) => isObject(value) && hasOnly(value, ['cup', 'angle']) && isCup(value.cup) && isAngle(value.angle);

export const isValidEdge = (value: unknown) =>
    isObject(value) && hasOnly(value, EDGE_KEYS) && isCup(value.cup) && EDGE_SIDES.includes(value.side as string)
    && isOptional(value.angle, isAngle) && isOptional(value.double, isFlag) && isOptional(value.spinOut, isFlag)
    && isOptional(value.second, isContact)
    && isOptional(value.contacts, contacts => Array.isArray(contacts) && contacts.length <= MAX_CONTACTS && contacts.every(isContact))
    && isOptional(value.count, count => Number.isInteger(count) && (count as number) >= 1 && (count as number) <= MAX_CONTACTS);

// Beruehrungen der Reihe nach: Kante (Becher, Winkel) oder Tisch (Stelle)
const isValidTouches = (value: unknown) =>
    Array.isArray(value) && value.length <= MAX_CONTACTS && value.every(touch => isContact(touch) || isValidSpot(touch));

const isValidSide = (value: unknown) => value === 'links' || value === 'rechts';

const MAX_TIMING_MS = 60 * 60 * 1000;
const isDuration = (value: unknown) => isNumber(value, MAX_TIMING_MS) && value >= 0;
export const isValidTiming = (value: unknown) =>
    isObject(value) && hasOnly(value, ['hold', 'holdEstimated', 'gap', 'gapEstimated'])
    && isOptional(value.hold, isDuration) && isOptional(value.gap, isDuration)
    && isOptional(value.holdEstimated, isFlag) && isOptional(value.gapEstimated, isFlag);

// "Vom Tisch": nur gesetzt oder gar nicht
const isMarked = (value: unknown) => value === true;

const CHECKS: Record<string, (value: unknown) => boolean> = { spot: isValidSpot, bounceSpot: isValidSpot, edge: isValidEdge, touches: isValidTouches, side: isValidSide, timing: isValidTiming, offTable: isMarked };

const cleanDetails = <T>(value: T): T => {
    if (!isObject(value)) return value;
    const invalid = Object.keys(CHECKS).filter(key => value[key] !== undefined && !CHECKS[key](value[key]));
    if (!invalid.length) return value;
    return Object.fromEntries(Object.entries(value).filter(([key]) => !invalid.includes(key))) as T;
};

// Laufendes Spiel: die Angaben stehen direkt an der Aktion
export const cleanActions = (actions: any[]): any[] => actions.map(cleanDetails);

// Gespeichertes Spiel: die Angaben stehen in data des Eintrags, die Zugzeit am Eintrag selbst
export const cleanTurns = (turns: unknown): any => Array.isArray(turns)
    ? turns.map(turn => {
        if (!isObject(turn)) return turn;
        const data = cleanDetails(turn.data);
        const { timing, ...rest } = turn;
        if (timing !== undefined && !isValidTiming(timing)) return { ...rest, data };
        return data === turn.data ? turn : { ...turn, data };
    })
    : turns;

// Aenderungen an einem Spiel: nur wenn der Verlauf mitkommt
export const withCleanTurns = (body: any) => body && Array.isArray(body.turns) ? { ...body, turns: cleanTurns(body.turns) } : body;
