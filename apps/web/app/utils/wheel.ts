// Gluecksrad der Auslosung: Wer weniger Spiele hat, bekommt ein groesseres Feld und wird eher gezogen

type Slice = { start: number; size: number }; // in Grad, im Uhrzeigersinn

// Abstand zum Team mit den meisten Spielen + 1. Haben alle gleich viele, sind alle Felder gleich gross
export const getWheelWeights = (gameCounts: number[]) => {
  const max = Math.max(0, ...gameCounts);
  return gameCounts.map((count) => max - count + 1);
};

const getTotal = (weights: number[]) =>
  weights.reduce((sum, weight) => sum + weight, 0);

export const getWheelSlices = (weights: number[]): Slice[] => {
  const total = getTotal(weights);
  let start = 0;
  return weights.map((weight) => {
    const slice = { start, size: (weight / total) * 360 };
    start += slice.size;
    return slice;
  });
};

// random: 0 bis unter 1. Die Chance entspricht genau der Groesse des Felds
export const drawWeighted = (weights: number[], random = Math.random()) => {
  let rest = random * getTotal(weights);
  const index = weights.findIndex((weight) => (rest -= weight) < 0);
  return index < 0 ? weights.length - 1 : index;
};

// Drehung (wird immer groesser), nach der ein zufaelliger Punkt des Felds unter dem Zeiger (rechts, 0 Grad) steht.
// Der Rand des Felds bleibt frei, damit das Ergebnis eindeutig aussieht
export const getSpinRotation = (
  rotation: number,
  { start, size }: Slice,
  turns: number,
  random = Math.random(),
) => {
  const target = start + (0.1 + random * 0.8) * size;
  return rotation + turns * 360 + ((((-target - rotation) % 360) + 360) % 360);
};
