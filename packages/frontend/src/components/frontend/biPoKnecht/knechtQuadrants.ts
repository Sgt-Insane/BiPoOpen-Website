import { getTurnCupPositions } from '@/components/shared/MatchElement/cupHistory';
import { CUP_COUNT, CUP_ROWS, OVERTIME_FORMATION, RE_RACK_FORMATIONS } from './knechtEngine';
import { getAxes, type RackGeometry } from './knechtEdges';
import { getScoringTeam } from './knechtStats';

// Wohin gehen die Fehlwuerfe? Vier Felder um den Schwerpunkt der Becher, die gerade stehen, aus Sicht des Werfers.
// Berechnet aus der gespeicherten Landestelle, kostet also keinen Klick und geht auch fuer alte Spiele.

type Point = { x: number; y: number };

export type MissQuadrant = 'kurz-links' | 'kurz-rechts' | 'lang-links' | 'lang-rechts';
export const MISS_QUADRANTS: MissQuadrant[] = ['lang-links', 'lang-rechts', 'kurz-links', 'kurz-rechts'];
export const QUADRANT_LABELS: Record<MissQuadrant, string> = {
    'kurz-links': 'kurz links', 'kurz-rechts': 'kurz rechts', 'lang-links': 'lang links', 'lang-rechts': 'lang rechts',
};

// Abstand der Bechermitten in Becherdurchmessern (siehe .kn-pyramid und .kn-row in KnechtRack.vue)
export const CUP_STEP = 1.14;

// Lage der Becher in den Einheiten der Landestelle: Ursprung Becher 1, x nach rechts, y nach hinten
export const CUP_SPOTS: Point[] = CUP_ROWS.flatMap((row, rowIndex) =>
    row.map((_, position) => ({ x: (position - rowIndex / 2) * CUP_STEP, y: rowIndex * CUP_STEP })));

export const getCentroid = (cups: number[]): Point | null => cups.length ? {
    x: cups.reduce((sum, cup) => sum + CUP_SPOTS[cup].x, 0) / cups.length,
    y: cups.reduce((sum, cup) => sum + CUP_SPOTS[cup].y, 0) / cups.length,
} : null;

// Feld einer Landestelle. standing: Becher, die in dem Moment standen
export const getQuadrant = (spot: Point, standing: number[]): MissQuadrant | null => {
    const center = getCentroid(standing);
    if (!center || !Number.isFinite(spot.x) || !Number.isFinite(spot.y)) return null;
    return `${spot.y < center.y ? 'kurz' : 'lang'}-${spot.x < center.x ? 'links' : 'rechts'}`;
};

const SIDE_ANGLES: Record<EdgeSide, number> = {
    vorne: 0, 'vorne-rechts': 45, rechts: 90, 'hinten-rechts': 135, hinten: 180, 'hinten-links': -135, links: -90, 'vorne-links': -45,
};

// Landestelle eines Nullwurfs. Nur an der Kante gewesen, ohne Landestelle: die (erste) Stelle am Becherrand
export const getMissSpot = (data: { spot?: Point; edge?: EdgeHit } | null | undefined): Point | null => {
    if (data?.spot) return data.spot;
    const edge = data?.edge;
    const cup = edge && CUP_SPOTS[edge.cup];
    if (!edge || !cup) return null;
    const radians = (edge.angle ?? SIDE_ANGLES[edge.side] ?? 0) * Math.PI / 180;
    return { x: cup.x + Math.sin(radians) / 2, y: cup.y - Math.cos(radians) / 2 };
};

export const getMissQuadrant = (data: { spot?: Point; edge?: EdgeHit } | null | undefined, standing: number[]): MissQuadrant | null => {
    const spot = getMissSpot(data);
    return spot && getQuadrant(spot, standing);
};

export type MissDistribution = {
    quadrants: Record<MissQuadrant, number>;
    total: number;                                  // Nullwuerfe mit bekannter Stelle
    airballs: { links: number; rechts: number };    // Airballs mit bekannter Seite
};

export const createMissDistribution = (): MissDistribution => ({
    quadrants: { 'kurz-links': 0, 'kurz-rechts': 0, 'lang-links': 0, 'lang-rechts': 0 }, total: 0, airballs: { links: 0, rechts: 0 },
});

// Feld je Nullwurf eines gespeicherten Spiels (turnIndex -> Feld): spielt nach, welche Becher jeweils standen.
// Leer, wenn der Verlauf nicht zusammenpasst (alte Spiele ohne Re-Rack-Eintraege): lieber nichts als falsche Felder.
export const getMissQuadrants = (match: Pick<Match, 'turns' | 'events'>): Map<number, MissQuadrant> => {
    const quadrants = new Map<number, MissQuadrant>();
    const turns = match.turns ?? [];
    const events = match.events ?? [];
    const standing = [0, 1].map(() => new Set(Array.from({ length: CUP_COUNT }, (_, cup) => cup)));
    const lastFallen: (number | null)[] = [null, null];
    let throwingTeam: number | null = null;

    for (let index = 0; index < turns.length; index++) {
        const turn = turns[index];
        events.filter(event => event.afterTurnIndex === index).forEach(event => {
            if (event.kind === 'overtime') [0, 1].forEach(owner => { standing[owner] = new Set(OVERTIME_FORMATION); });
            if (event.kind === 'reRack') {
                const owner = 1 - event.teamIndex;
                standing[owner] = new Set(RE_RACK_FORMATIONS[standing[owner].size] ?? standing[owner]);
            }
        });
        const isThrow = turn.type !== 'owncup' && turn.type !== 'penalty';
        // Neuer Zug: ein einzelner Restbecher steht jetzt an der Spitze (wie im Regelwerk)
        if (isThrow && turn.teamIndex !== throwingTeam) {
            throwingTeam = turn.teamIndex;
            const target = 1 - turn.teamIndex;
            if (standing[target]?.size === 1) standing[target] = new Set([0]);
        }
        if (turn.type === 'miss') {
            const target = 1 - turn.teamIndex;
            const cups = [...(standing[target] ?? [])];
            // Letzter Becher schon getroffen: der zweite Ball geht nur noch auf diesen
            const quadrant = getMissQuadrant(turn.data as { spot?: Point; edge?: EdgeHit } | null, cups.length || lastFallen[target] === null ? cups : [lastFallen[target]!]);
            if (quadrant) quadrants.set(index, quadrant);
            continue;
        }
        const owner = 1 - getScoringTeam(turn);
        for (const cup of getTurnCupPositions(turn)) {
            // Restbecher kam schon mit dem Zugwechsel an die Spitze, ohne dass seitdem jemand geworfen hat (eigener Becher)
            if (cup === 0 && standing[owner]?.size === 1) standing[owner] = new Set([0]);
            if (!standing[owner]?.delete(cup)) return new Map();
            lastFallen[owner] = cup;
        }
    }
    return quadrants;
};

// Airball: links oder rechts der Mitte der stehenden Becher
export const getAirballSide = (spot: Point, standing: number[]): 'links' | 'rechts' =>
    spot.x < (getCentroid(standing)?.x ?? 0) ? 'links' : 'rechts';

export type ScreenRect = { left: number; top: number; right: number; bottom: number };

// Rechteck des Felds auf dem Bildschirm. Die Richtungen kommen aus der Lage der Becher (Feld gedreht, Schiri quer ...).
export const getQuadrantRect = (quadrant: MissQuadrant, standing: number[], geometry: RackGeometry, bounds: ScreenRect): ScreenRect | null => {
    if (!standing.length) return null;
    const { right, front } = getAxes(geometry);
    const center = {
        x: standing.reduce((sum, cup) => sum + geometry.centers[cup].x, 0) / standing.length,
        y: standing.reduce((sum, cup) => sum + geometry.centers[cup].y, 0) / standing.length,
    };
    const [depth, side] = quadrant.split('-');
    const rect = { ...bounds };
    [{ axis: right, sign: side === 'rechts' ? 1 : -1 }, { axis: front, sign: depth === 'kurz' ? 1 : -1 }].forEach(({ axis, sign }) => {
        if (Math.abs(axis.x) > Math.abs(axis.y)) {
            if (axis.x * sign > 0) rect.left = center.x; else rect.right = center.x;
        } else if (axis.y * sign > 0) rect.top = center.y; else rect.bottom = center.y;
    });
    return rect;
};
