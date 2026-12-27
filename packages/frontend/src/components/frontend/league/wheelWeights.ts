// Gluecksrad der Auslosung: wer weniger Spiele hat, bekommt ein groesseres Feld und wird eher gezogen.

// Gewicht = Abstand zum Team mit den meisten Spielen + 1. Haben alle gleich viele, sind alle Felder gleich gross.
export const getWheelWeights = (gameCounts: number[]) => {
    const max = Math.max(0, ...gameCounts);
    return gameCounts.map(count => max - count + 1);
};

// Felder im Uhrzeigersinn ab 0 Grad, zusammen 360 Grad
export const getWheelAngles = (weights: number[]) => {
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let start = 0;
    return weights.map((weight) => {
        const size = weight / total * 360;
        const angle = { start, size };
        start += size;
        return angle;
    });
};

// random: 0 bis unter 1. Die Chance entspricht genau der Groesse des Felds.
export const drawWeighted = (weights: number[], random = Math.random()) => {
    let rest = random * weights.reduce((sum, weight) => sum + weight, 0);
    const index = weights.findIndex(weight => (rest -= weight) < 0);
    return index < 0 ? weights.length - 1 : index;
};

// Drehung (wird immer groesser), nach der ein zufaelliger Punkt des Felds unter dem Zeiger (rechts, 0 Grad) steht.
// Der Rand des Felds bleibt frei, damit das Ergebnis eindeutig aussieht.
export const getSpinRotation = (rotation: number, { start, size }: { start: number; size: number }, fullTurns: number, random = Math.random()) => {
    const targetAngle = start + (0.1 + random * 0.8) * size;
    const offset = (((360 - targetAngle - rotation) % 360) + 360) % 360;
    return rotation + fullTurns * 360 + offset;
};
