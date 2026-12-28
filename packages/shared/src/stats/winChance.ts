import type { GameEvent } from "../gameEvent";
import { OVERTIME_FORMATION } from "../knecht/engine";
import { getEventScore } from "./cupHistory";
import { ELO_SCALE } from "./elo";
import { CUP_COUNT } from "./formations";
import type { Pair } from "./statGame";
import { getTrickshotThrows, HIT_TYPES } from "./throwStats";

// Siegchance waehrend des Spiels: ein vereinfachtes Becher-Rennen.
// - Je Zug wirft ein Team zwei Baelle, jeder trifft mit der Trefferquote des Teams; zwei Treffer = Balls Back.
// - Wer zuerst alle Becher abraeumt, gewinnt, ausser der Gegner schafft im Nachwurf den Rest (dann Verlaengerung, 50/50).
// - Vor dem Spiel ist die Trefferquote so gewaehlt, dass die Chance der Elo-Erwartung entspricht.
//   Im Spiel fliesst die tatsaechliche Trefferquote je Team immer staerker ein.

const BASE_ACCURACY = 0.3; // typische Trefferquote je Ball
const PRIOR_THROWS = 16; // so viele Wuerfe "zaehlt" die Erwartung vor dem Spiel
// Das Modell kennt keine Serien (On Fire, Balls Back am Stueck) und ist dadurch zu sicher:
// Abstand zu 50 % wird gedaempft (an echten Spielen abgeglichen)
const CONFIDENCE = 0.8;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

// Wahrscheinlichkeit, im Nachwurf die restlichen Becher zu treffen (jeder Treffer bringt den Ball zurueck)
const getRebuttal = (cups: number, hit: number) =>
  (1 - (1 - hit) * (1 - hit)) ** cups;

// P(Seite 0 gewinnt) fuer alle Restbecher und je nachdem, wer am Zug ist
const solveRace = (hit: Pair<number>, maxCups: number) => {
  const table = Array.from({ length: maxCups + 1 }, () =>
    Array.from({ length: maxCups + 1 }, (): Pair<number> => [0, 0]),
  );
  const [[miss0, one0, two0], [miss1, one1, two1]] = hit.map((h) => [
    (1 - h) * (1 - h),
    2 * h * (1 - h),
    h * h,
  ]) as Pair<[number, number, number]>;
  // a: Becher, die Seite 0 noch treffen muss, b: die Seite 1 noch treffen muss
  const get = (a: number, b: number, side: 0 | 1): number => {
    if (a <= 0) return 1 - 0.5 * getRebuttal(b, hit[1]);
    if (b <= 0) return 0.5 * getRebuttal(a, hit[0]);
    return table[a]![b]![side];
  };
  for (let sum = 2; sum <= maxCups * 2; sum++) {
    for (
      let a = Math.max(1, sum - maxCups);
      a <= Math.min(maxCups, sum - 1);
      a++
    ) {
      const b = sum - a;
      // Ein Treffer: die andere Seite ist dran. Zwei Treffer: nochmal (Balls Back)
      const rest0 =
        one0 * get(a - 1, b, 1) +
        two0 * (a <= 2 ? get(0, b, 1) : get(a - 2, b, 0));
      const rest1 =
        one1 * get(a, b - 1, 0) +
        two1 * (b <= 2 ? get(a, 0, 0) : get(a, b - 2, 1));
      // Beide verfehlen: Der Zug wechselt hin und her, geschlossen geloest
      const chance = (miss0 * rest1 + rest0) / (1 - miss0 * miss1);
      table[a]![b] = [chance, miss1 * chance + rest1];
    }
  }
  return get;
};

const getHitRates = (skill: number): Pair<number> => [
  BASE_ACCURACY * (1 + skill),
  BASE_ACCURACY * (1 - skill),
];
// Trefferquoten vor dem Spiel so, dass das Rennen bei vollen Bechern die Elo-Erwartung ergibt
const calibrate = (expected: number) => {
  let low = -0.9,
    high = 0.9;
  for (let step = 0; step < 30; step++) {
    const middle = (low + high) / 2;
    const race = solveRace(getHitRates(middle), CUP_COUNT);
    if (
      (race(CUP_COUNT, CUP_COUNT, 0) + race(CUP_COUNT, CUP_COUNT, 1)) / 2 <
      expected
    )
      low = middle;
    else high = middle;
  }
  return getHitRates((low + high) / 2);
};

// Durchschnitt beider Seiten nach der Formel der Weltrangliste
export const getEloExpectation = (rating: number, enemyRating: number) =>
  1 / (1 + 10 ** ((enemyRating - rating) / ELO_SCALE));

export type WinPoint = { time: Date | null; chance: number };

// Siegchance von Seite 0 vor dem Spiel und nach jedem Wurf. nextSide: wer nach dem letzten dran ist
export const getWinChances = (
  events: GameEvent[],
  nextSide: 0 | 1,
  expected = 0.5,
): WinPoint[] => {
  const prior = calibrate(clamp(expected, 0.03, 0.97));
  const remaining: Pair<number> = [CUP_COUNT, CUP_COUNT];
  const throws: Pair<number> = [0, 0];
  const hits: Pair<number> = [0, 0];
  const trickshots = getTrickshotThrows(events);

  const getChance = (side: 0 | 1) => {
    const getRate = (team: 0 | 1) =>
      clamp(
        (hits[team] + prior[team] * PRIOR_THROWS) /
          (throws[team] + PRIOR_THROWS),
        0.05,
        0.9,
      );
    const race = solveRace([getRate(0), getRate(1)], Math.max(...remaining, 1))(
      ...remaining,
      side,
    );
    // Vor dem ersten Becher bleibt es bei der Elo-Erwartung
    return remaining.every((cups) => cups === CUP_COUNT)
      ? race
      : 0.5 + (race - 0.5) * CONFIDENCE;
  };

  const isThrow = ({ position }: GameEvent) => position !== null;
  const points: WinPoint[] = [
    { time: null, chance: getChance(events.find(isThrow)?.side ?? nextSide) },
  ];
  events.forEach((event, index) => {
    if (event.type === "overtime") remaining.fill(OVERTIME_FORMATION.length);
    if (!isThrow(event)) return;
    const isHit = HIT_TYPES.includes(event.type);
    // Airball beim Trickshot zaehlt nicht als Wurf
    if (
      isHit ||
      event.type === "miss" ||
      (event.type === "airball" && !trickshots.has(event))
    ) {
      throws[event.side]++;
      if (isHit) hits[event.side]++;
    }
    const { side, cups } = getEventScore(event);
    remaining[side] = Math.max(0, remaining[side] - cups);
    points.push({
      time: event.time,
      chance: getChance(
        events.slice(index + 1).find(isThrow)?.side ?? nextSide,
      ),
    });
  });
  return points;
};
