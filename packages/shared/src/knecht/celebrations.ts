import { findFormation, findMatchFormation } from "../stats/formations";
import {
  getStandingCups,
  getTeamPoints,
  type KnechtAction,
  type KnechtState,
} from "./engine";

// Welche Animationen eine Aktion ausloest: im Knecht und im Highlight-Video

// Grosse Animation wie beim Bowling. Zusaetzlich zu den Bannern der Engine auch fuer Aktionen ohne Regelfolge.
export type KnechtCelebrationKind =
  | "bomb"
  | "on-fire"
  | "heating-up"
  | "ballsback"
  | "deathcup"
  | "nachwurf"
  | "overtime"
  | "bouncer"
  | "rerack"
  | "trickshot"
  | "trickshot-hit"
  | "lastcup"
  | "formation"
  | "yellow-card"
  | "red-card"
  | "hit"
  | "airball"
  | "equalizer"
  | "miss"
  | "owncup"
  | "mirror-match"
  | "symmetry-match";

// Neue benannte Formation der stehenden Becher, je Rack (Team, dem die Becher gehoeren)
export const getNewFormations = (before: KnechtState, next: KnechtState) =>
  ([0, 1] as const).flatMap((rackIndex) => {
    if (next.status !== "playing") return [];
    const standing = getStandingCups(next.racks[rackIndex]);
    if (standing.join() === getStandingCups(before.racks[rackIndex]).join())
      return [];
    const formation = findFormation(standing);
    return formation ? [{ rackIndex, formation }] : [];
  });

export const getCupNumbers = (rack: KnechtState["racks"][number]) =>
  getStandingCups(rack).map((index) => index + 1);

// Beide Tische spiegeln sich, weil gerade ein Becher weg ist. Neu aufgestellte Becher (Re-Rack, Verlaengerung) zaehlen nicht
export const getNewMatchFormation = (
  before: KnechtState,
  next: KnechtState,
  action: KnechtAction,
) => {
  if (
    next.status !== "playing" ||
    action.type === "reRack" ||
    next.events.includes("overtime")
  )
    return null;
  const isUnchanged = ([0, 1] as const).every(
    (side) =>
      getStandingCups(next.racks[side]).join() ===
      getStandingCups(before.racks[side]).join(),
  );
  return isUnchanged
    ? null
    : findMatchFormation([
        getStandingCups(next.racks[0]),
        getStandingCups(next.racks[1]),
      ]);
};

// Folgen fuer den naechsten Ball/Zug: kommen nach dem Treffer und nach einer neuen Formation
const FOLLOW_UP_EVENTS: KnechtCelebrationKind[] = [
  "heating-up",
  "on-fire",
  "ballsback",
  "nachwurf",
  "overtime",
];

// Animationen einer Aktion in der Reihenfolge, in der es am Tisch passiert:
// 1. der Wurf selbst (letzter Becher, Bombe, Bouncer, Trickshot ...)
// 2. neue benannte Formation der stehenden Becher
// 3. Mirror Match oder Symmetry Match (beide Tische zusammen)
// 4. was daraus fuer den naechsten Ball/Zug folgt (Heaten Up, On Fire, Balls Back, Nachwurf, Verlaengerung)
export const getCelebrations = (
  before: KnechtState,
  next: KnechtState,
  action: KnechtAction,
  previous?: KnechtAction,
) => {
  const throwKinds: KnechtCelebrationKind[] = [];
  const newTurn =
    next.turns.length > before.turns.length
      ? next.turns[next.turns.length - 1]
      : null;
  if (newTurn?.type === "lastCup" && next.status === "playing")
    throwKinds.push("lastcup");
  if (next.events.includes("deathcup")) throwKinds.push("deathcup");
  else if (next.events.includes("bomb")) throwKinds.push("bomb");
  else if (action.type === "reRack") throwKinds.push("rerack");
  else if (action.type === "elbow")
    throwKinds.push(action.cups.length ? "red-card" : "yellow-card");
  else if (action.type === "trickshot") throwKinds.push("trickshot");
  else if (action.type === "ownCup") throwKinds.push("owncup");
  else if (action.type === "throw" && action.outcome === "hit") {
    if (previous?.type === "trickshot" && previous.catcher === action.player)
      throwKinds.push("trickshot-hit");
    else if (action.bouncer) throwKinds.push("bouncer");
  }
  // Normaler Treffer ohne Besonderheit
  if (!throwKinds.length && action.type === "throw" && action.outcome === "hit")
    throwKinds.push("hit");
  if (action.type === "throw" && action.outcome === "airball")
    throwKinds.push("airball");
  if (action.type === "throw" && action.outcome === "miss")
    throwKinds.push("miss");
  // Ausgleich: gleicher Stand, nachdem ein Team gefuehrt hat (wie die Highlights im Spielverlauf).
  // Ersetzt die normale Treffer-Animation, besondere Wuerfe (Bombe ...) kommen zuerst.
  const [pointsBefore, pointsAfter] = [
    getTeamPoints(before),
    getTeamPoints(next),
  ];
  if (
    next.status === "playing" &&
    pointsAfter[0] === pointsAfter[1] &&
    pointsAfter[0] > 0 &&
    pointsBefore[0] !== pointsBefore[1]
  ) {
    if (throwKinds.at(-1) === "hit") throwKinds.pop();
    throwKinds.push("equalizer");
  }
  const followUps = next.events.filter((event) =>
    (FOLLOW_UP_EVENTS as string[]).includes(event),
  ) as KnechtCelebrationKind[];
  // Verlaengerung: neu aufgestellte Becher sind keine geworfene Formation. Re-Rack: nur Formationen, die
  // auch so aufgestellt gelten duerfen (nicht z.B. die Merkel-Raute)
  const formations = followUps.includes("overtime")
    ? []
    : getNewFormations(before, next).filter(
        (entry) => action.type !== "reRack" || !entry.formation.onlyByThrows,
      );
  return {
    throwKinds,
    formations,
    matchFormation: getNewMatchFormation(before, next, action),
    followUps,
  };
};
