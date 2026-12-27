import { CUP_COUNT } from './knechtEngine';

// Benannte Formationen der noch stehenden Becher. Sobald nach einer Aktion genau diese Becher stehen,
// zeigt der Knecht eine Animation. Gespiegelte Formationen zaehlen automatisch mit.
//
// Becher-Nummern aus Sicht des Werfers (Nummer = Index in der Engine + 1):
//
//        7   8   9   10      hinten
//          4   5   6
//            2   3
//              1             vorne (Spitze)
//
// Einzige Quelle fuer Knecht, Spielverlauf und Erfolge im Profil: Namen einfach hier aendern oder neue Zeilen ergaenzen.

export type FormationEffect = 'wall' | 'donut' | 'hole' | 'towers' | 'stripe' | 'hair' | 'eye' | 'spin' | 'diamond'
    | 'mankini' | 'letter' | 'van' | 'pyramid' | 'plug' | 'triangle' | 'pipeline' | 'checkpoint' | 'bra';

export type KnechtFormation = {
    name: string;
    cups: number[];             // stehende Becher (Nummern 1-10)
    effect: FormationEffect;    // Zusatzeffekt der Animation
    onlyByThrows?: boolean;     // zaehlt nur, wenn Wuerfe sie stehen lassen, nicht wenn ein Re-Rack sie aufstellt
};

// [Farbe, dunkler Ton] der Animation und des Bilds
export const FORMATION_COLORS: Record<FormationEffect, [string, string]> = {
    wall: ['#8B5E3C', '#3B2414'],
    donut: ['#F27BAA', '#7A2848'],
    hole: ['#8E4EC6', '#3A1260'],
    towers: ['#5DB2E6', '#2B6C9C'],
    stripe: ['#1F8A70', '#26302D'],
    hair: ['#5B7391', '#141B28'],
    eye: ['#C1121F', '#1A0004'],
    spin: ['#5B6B7A', '#1F262E'],
    diamond: ['#C2151C', '#5E070C'],
    mankini: ['#3FA9D6', '#175F85'],
    letter: ['#E2001A', '#5E000B'],
    van: ['#C1121F', '#16181B'],
    pyramid: ['#2F9E6E', '#0B3325'],
    plug: ['#D6409F', '#5B1140'],
    triangle: ['#1479B8', '#062B45'],
    pipeline: ['#2C7DA0', '#012A4A'],
    checkpoint: ['#5F7486', '#1B242C'],
    bra: ['#D6336C', '#5E1130'],
};

// Hintergrund hinter dem Bild einer Formation (die Becher haben weisse Raender)
export const getFormationTileStyle = ({ effect }: KnechtFormation) => {
    const [color, dark] = FORMATION_COLORS[effect];
    return { background: `radial-gradient(circle at 50% 45%, color-mix(in srgb, ${color} 60%, ${dark}) 0%, ${dark} 100%)` };
};

const allExcept = (...missing: number[]) => Array.from({ length: CUP_COUNT }, (_, i) => i + 1).filter(cup => !missing.includes(cup));

export const KNECHT_FORMATIONS: KnechtFormation[] = [
    { name: 'Berliner Mauer', cups: [7, 8, 9, 10], effect: 'wall' },
    { name: 'Donut', cups: [2, 3, 4, 6, 8, 9], effect: 'donut' },
    { name: 'Arschlochbecher', cups: allExcept(5), effect: 'hole' },
    { name: 'Twin Towers', cups: [2, 3], effect: 'towers' },
    { name: 'Gazastreifen', cups: allExcept(3, 5, 8), effect: 'stripe' },
    { name: 'Friedrich', cups: allExcept(2, 3, 5), effect: 'hair' },
    { name: 'Sharingan', cups: [1, 3, 4, 7, 9, 10], effect: 'eye' },     // gespiegelt: 1 2 6 7 8 10
    { name: 'Bierpong Swastika', cups: [1, 3, 4, 5, 7, 9, 10], effect: 'spin' },  // Sharingan + 5, Windmuehle mit drei Fluegeln
    // Raute aus 1 2 3 5. Genau so stellt der Re-Rack 4 Becher auf: dann zaehlt sie nicht
    { name: 'Merkel-Raute', cups: [1, 2, 3, 5], effect: 'diamond', onlyByThrows: true },
    { name: 'Mauerfall', cups: [7, 8, 10], effect: 'wall' },             // Berliner Mauer mit Loch, gespiegelt: 7 9 10
    { name: 'Checkpoint Charlie', cups: [1, 7, 8, 9, 10], effect: 'checkpoint' },
    { name: 'Borat', cups: [1, 2, 3, 4, 6, 7, 10], effect: 'mankini' },
    { name: 'Arbeitsamt', cups: allExcept(5, 9, 10), effect: 'letter' }, // das A aus dem Logo auf dem Kopf: Loch in der Mitte, 7 und 8 sind der Querbalken
    { name: 'A-Team', cups: allExcept(8, 9), effect: 'van' },            // grosses A mit Querstrich
    { name: 'Illuminati', cups: [1, 5, 7, 10], effect: 'pyramid' },      // Dreieck mit Auge in der Mitte
    { name: 'Bermudadreieck', cups: [1, 7, 10], effect: 'triangle' },    // nur die Ecken
    { name: 'Buttplug', cups: allExcept(4, 6), effect: 'plug' },
    { name: 'Nord Stream', cups: [1, 2, 3, 4, 7, 8], effect: 'pipeline' },  // zwei Roehren, die zweite (8 5 3) hat bei 5 ein Leck
    { name: 'BH', cups: allExcept(1, 2, 3, 5), effect: 'bra' },          // die Merkel-Raute ist weg, uebrig bleiben zwei Koerbchen (7 8 4 und 9 10 6)
];

// Spiegelung links <-> rechts aus Sicht des Werfers
const MIRROR: Record<number, number> = { 1: 1, 2: 3, 3: 2, 4: 6, 5: 5, 6: 4, 7: 10, 8: 9, 9: 8, 10: 7 };

const key = (cups: number[]) => [...cups].sort((a, b) => a - b).join(',');

const FORMATION_BY_KEY = new Map<string, KnechtFormation>();
KNECHT_FORMATIONS.forEach(formation => {
    FORMATION_BY_KEY.set(key(formation.cups), formation);
    const mirrored = key(formation.cups.map(cup => MIRROR[cup]));
    if (!FORMATION_BY_KEY.has(mirrored)) FORMATION_BY_KEY.set(mirrored, { ...formation, cups: formation.cups.map(cup => MIRROR[cup]) });
});

// Stehende Becher als Engine-Indizes (0-9) -> passende Formation oder null
export const findFormation = (standingIndices: number[]): KnechtFormation | null =>
    FORMATION_BY_KEY.get(key(standingIndices.map(index => index + 1))) ?? null;

// ─── Beide Tische zusammen ───
// Nummern gelten je Rack aus Sicht seines Werfers, die beiden stehen sich gegenueber. Dieselben Nummern auf beiden Seiten
// sind deshalb um den Mittelpunkt des Tischs gedreht (Symmetry Match), links-rechts vertauschte Nummern sind an der
// Mittellinie gespiegelt (Mirror Match). Trifft beides zu (Racks in sich symmetrisch), ist es ein Mirror Match.
export type MatchFormationKind = 'mirror-match' | 'symmetry-match';
export const MATCH_FORMATION_NAMES: Record<MatchFormationKind, string> = { 'mirror-match': 'Mirror Match', 'symmetry-match': 'Symmetry Match' };
// 10 gegen 10 ist der Anfang, 1 gegen 1 kaeme staendig
const MATCH_FORMATION_CUPS = { min: 2, max: 9 };

// Stehende Becher beider Racks als Engine-Indizes (0-9)
export const findMatchFormation = (racks: number[][]): MatchFormationKind | null => {
    const [first, second] = racks.map(rack => rack.map(index => index + 1));
    if (first.length !== second.length || first.length < MATCH_FORMATION_CUPS.min || first.length > MATCH_FORMATION_CUPS.max) return null;
    if (key(first.map(cup => MIRROR[cup])) === key(second)) return 'mirror-match';
    return key(first) === key(second) ? 'symmetry-match' : null;
};

export const cupNumber = (index: number) => index + 1;
