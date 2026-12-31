import type { Pair } from "./statGame";

export const CUP_COUNT = 10;

// Benannte Formationen der noch stehenden Becher. Sobald nach einem Wurf genau diese Becher stehen, zeigt der Knecht
// eine Animation und im Profil zaehlt die Stellung. Gespiegelte Formationen zaehlen automatisch mit.
//
// Becher-Nummern aus Sicht des Werfers (Nummer = Index in den Ereignissen + 1):
//
//        7   8   9   10      hinten
//          4   5   6
//            2   3
//              1             vorne (Spitze)

export type FormationEffect =
  | "wall"
  | "donut"
  | "hole"
  | "towers"
  | "stripe"
  | "hair"
  | "eye"
  | "spin"
  | "diamond"
  | "mankini"
  | "letter"
  | "van"
  | "pyramid"
  | "plug"
  | "triangle"
  | "pipeline"
  | "checkpoint"
  | "bra";

export type Formation = {
  name: string;
  cups: number[]; // stehende Becher (Nummern 1-10)
  variants?: number[][]; // dieselbe Stellung an anderen Plaetzen im Dreieck, zaehlt genauso
  effect: FormationEffect; // Zeichnung und Animation
  onlyByThrows?: boolean; // zaehlt nur, wenn Wuerfe sie stehen lassen, nicht wenn ein Re-Rack sie aufstellt
};

const allExcept = (...missing: number[]) =>
  Array.from({ length: CUP_COUNT }, (_, index) => index + 1).filter(
    (cup) => !missing.includes(cup),
  );

export const FORMATIONS: Formation[] = [
  { name: "Berliner Mauer", cups: [7, 8, 9, 10], effect: "wall" },
  { name: "Donut", cups: [2, 3, 4, 6, 8, 9], effect: "donut" },
  { name: "Arschlochbecher", cups: allExcept(5), effect: "hole" },
  {
    name: "Twin Towers",
    cups: [2, 3],
    variants: [
      [4, 5],
      [5, 6],
      [7, 8],
      [8, 9],
      [9, 10],
    ],
    effect: "towers",
  }, // zwei Becher nebeneinander in einer Reihe
  { name: "Gazastreifen", cups: allExcept(3, 5, 8), effect: "stripe" },
  { name: "Friedrich", cups: allExcept(2, 3, 5), effect: "hair" },
  { name: "Sharingan", cups: [1, 3, 4, 7, 9, 10], effect: "eye" }, // gespiegelt: 1 2 6 7 8 10
  { name: "Bierpong Swastika", cups: [1, 3, 4, 5, 7, 9, 10], effect: "spin" }, // Sharingan + 5, Windmuehle mit drei Fluegeln
  {
    name: "Merkel-Raute",
    cups: [1, 2, 3, 5],
    variants: [
      [2, 4, 5, 8],
      [3, 5, 6, 9],
    ],
    effect: "diamond",
    onlyByThrows: true,
  }, // so stellt der Re-Rack 4 Becher auf
  { name: "Mauerfall", cups: [7, 8, 10], effect: "wall" }, // Berliner Mauer mit Loch
  { name: "Checkpoint Charlie", cups: [1, 7, 8, 9, 10], effect: "checkpoint" },
  { name: "Borat", cups: [1, 2, 3, 4, 6, 7, 10], effect: "mankini" },
  { name: "Arbeitsamt", cups: allExcept(5, 9, 10), effect: "letter" }, // das A aus dem Logo auf dem Kopf
  { name: "A-Team", cups: allExcept(8, 9), effect: "van" }, // grosses A mit Querstrich
  { name: "Illuminati", cups: [1, 5, 7, 10], effect: "pyramid" }, // Dreieck mit Auge in der Mitte
  { name: "Bermudadreieck", cups: [1, 7, 10], effect: "triangle" },
  { name: "Buttplug", cups: allExcept(4, 6), effect: "plug" },
  { name: "Nord Stream", cups: [1, 2, 3, 4, 7, 8], effect: "pipeline" }, // zwei Roehren, die zweite hat bei 5 ein Leck
  { name: "BH", cups: allExcept(1, 2, 3, 5), effect: "bra" },
];

// Spiegelung links <-> rechts aus Sicht des Werfers
const MIRROR = [1, 3, 2, 6, 5, 4, 10, 9, 8, 7];

const getKey = (cups: number[]) => [...cups].sort((a, b) => a - b).join();

const byKey = new Map<string, Formation>();
for (const formation of FORMATIONS) {
  for (const cups of [formation.cups, ...(formation.variants ?? [])]) {
    byKey.set(getKey(cups), { ...formation, cups });
    const mirrored = cups.map((cup) => MIRROR[cup - 1]!);
    if (!byKey.has(getKey(mirrored)))
      byKey.set(getKey(mirrored), { ...formation, cups: mirrored });
  }
}

// Stehende Becher als Index (0-9) -> passende Formation
export const findFormation = (standing: Iterable<number>) =>
  byKey.get(getKey([...standing].map((index) => index + 1))) ?? null;

// ─── Beide Tische zusammen ───
// Nummern gelten je Rack aus Sicht seines Werfers, die beiden stehen sich gegenueber. Dieselben Nummern auf beiden Seiten
// sind deshalb um den Mittelpunkt des Tischs gedreht (Symmetry Match), links-rechts vertauschte Nummern sind an der
// Mittellinie gespiegelt (Mirror Match). Trifft beides zu (Racks in sich symmetrisch), ist es ein Mirror Match
export type MatchFormationKind = "mirror-match" | "symmetry-match";
export const MATCH_FORMATION_NAMES: Record<MatchFormationKind, string> = {
  "mirror-match": "Mirror Match",
  "symmetry-match": "Symmetry Match",
};
// 10 gegen 10 ist der Anfang, 1 gegen 1 kaeme staendig
const MATCH_FORMATION_CUPS = { min: 2, max: 9 };

// Stehende Becher beider Seiten als Index (0-9)
export const findMatchFormation = (
  racks: Pair<Iterable<number>>,
): MatchFormationKind | null => {
  const [first, second] = racks.map((rack) =>
    [...rack].map((index) => index + 1),
  ) as Pair<number[]>;
  if (
    first.length !== second.length ||
    first.length < MATCH_FORMATION_CUPS.min ||
    first.length > MATCH_FORMATION_CUPS.max
  )
    return null;
  if (getKey(first.map((cup) => MIRROR[cup - 1]!)) === getKey(second))
    return "mirror-match";
  return getKey(first) === getKey(second) ? "symmetry-match" : null;
};
