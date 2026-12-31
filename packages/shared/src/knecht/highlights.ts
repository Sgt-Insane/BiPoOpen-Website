import { getCelebrations, type KnechtCelebrationKind } from "./celebrations";
import {
  applyAction,
  createInitialState,
  type KnechtAction,
  type KnechtConfig,
} from "./engine";

// Welche Momente eines Spiels ins Highlight-Video gehoeren. Das Kamera-Handy laedt danach die Stuecke dazu hoch, der
// Worker waehlt am Ende aus der fertigen Liste der Aktionen aus

export type HighlightMoment = {
  index: number; // Aktion
  time: number; // Serverzeit des Eintragens, der Wurf liegt 1 bis 2 Sekunden davor
  score: number; // bis 100, wichtige zuerst
  from: number; // so viel vom Video gehoert dazu, Serverzeit
  to: number;
};

const SCORES: Partial<Record<KnechtCelebrationKind, number>> = {
  bomb: 100,
  lastcup: 100,
  deathcup: 100,
  overtime: 90,
  "trickshot-hit": 80,
  "on-fire": 70,
  ballsback: 60,
  bouncer: 60,
  equalizer: 55,
  nachwurf: 50,
  owncup: 40,
  rerack: 35,
  "mirror-match": 25,
  "symmetry-match": 25,
  formation: 15,
};
const FIRST_HIT = 75;
const END = 100;

const BEFORE_MS = 6000;
const AFTER_MS = 3000;
const AFTER_RERACK_MS = 6000;
const AFTER_END_MS = 7000; // Jubel
// So schnell wirft niemand zweimal: Die Eintraege wurden nachgeholt, und die Zeit stimmt nicht
const MIN_GAP_MS = 1200;

export const getHighlightMoments = (
  config: KnechtConfig,
  actions: KnechtAction[],
): HighlightMoment[] => {
  const moments: HighlightMoment[] = [];
  const hasHit = [false, false];
  let state = createInitialState(config);
  for (const [index, action] of actions.entries()) {
    const before = state;
    // Passt nicht zu den Regeln: Ab hier ist der Spielstand unbekannt
    try {
      state = applyAction(state, action);
    } catch {
      break;
    }
    const previous = actions[index - 1];
    const { throwKinds, formations, matchFormation, followUps } =
      getCelebrations(before, state, action, previous);
    const kinds: KnechtCelebrationKind[] = [
      ...throwKinds,
      ...formations.map(() => "formation" as const),
      ...(matchFormation ? [matchFormation] : []),
      ...followUps,
    ];
    let score = Math.max(0, ...kinds.map((kind) => SCORES[kind] ?? 0));
    const isHit =
      action.type === "throw" && "outcome" in action
        ? action.outcome === "hit"
        : false;
    if (isHit && !hasHit[before.activeTeamIndex]) {
      hasHit[before.activeTeamIndex] = true;
      score = Math.max(score, FIRST_HIT);
    }
    const isEnd = state.status === "over";
    if (isEnd) score = END;
    // Ohne gemeinsame Uhr laesst sich der Wurf im Video nicht finden
    if (!score || action.clock !== "server") continue;
    if (
      score < END &&
      action.type === "throw" &&
      previous &&
      action.time - previous.time < MIN_GAP_MS
    )
      continue;
    const isReRack = action.type === "reRack";
    moments.push({
      index,
      time: action.time,
      score,
      from: action.time - (isReRack ? 1000 : BEFORE_MS),
      to:
        action.time +
        (isEnd ? AFTER_END_MS : isReRack ? AFTER_RERACK_MS : AFTER_MS),
    });
  }
  return moments;
};
