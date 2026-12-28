// Regelwerk des BiPo Knecht als reine Funktionen, ohne Vue und ohne DOM.
// Der Spielstand entsteht immer durch Nachspielen der Aktionen (replay). Dadurch sind
// Rueckgaengig, das nachtraegliche Bearbeiten einzelner Wuerfe und der Testbench trivial.
//
// Becher eines Racks: Index 0..9 im Dreieck, Reihe 1 = 0, Reihe 2 = 1-2, Reihe 3 = 3-5, Reihe 4 = 6-9.
// Ein Becher ist entweder stehend, in dieser Runde getroffen (pending) oder getrunken (hit).
// Jeder genommene Becher bringt genau einem Team einen Punkt (Punkte = Becher), damit
// der Sieger auch in allen Statistiken der Seite (Summe der Spielerpunkte) vorne liegt.

import type { BallTouch, GameEvent, ThrowTiming } from "../gameEvent";
import { CUP_COUNT } from "../stats/formations";

export const BALLS_PER_ROUND = 2;
export const RE_RACKS_PER_TEAM = 2;
export const BOMB_CUPS = 3;

// Neue Formation nach einem Re-Rack (stehende Becher), immer mittig an der Pyramidenspitze
export const RE_RACK_FORMATIONS: Record<number, number[]> = {
  6: [0, 1, 2, 3, 4, 5],
  4: [0, 1, 2, 4],
  3: [0, 1, 2],
};
export const OVERTIME_FORMATION = [0, 1, 2];

// ─── Typen ───
export type TeamIndex = 0 | 1;
type ThrowEvent = Exclude<
  GameEvent,
  { type: "turnStart" | "reRack" | "nachwurf" | "overtime" }
>;
export type EdgeHit = NonNullable<
  Extract<GameEvent, { type: "miss" }>["data"]["edge"]
>;
// Ein Eintrag im Verlauf. Gespeichert wird er als GameEvent (getGameEvents in live.ts)
export type Turn = {
  teamIndex: TeamIndex;
  playerIndex: number;
  type: ThrowEvent["type"];
  data: ThrowEvent["data"];
  time: number;
  timing?: ThrowTiming; // Zugzeit
};

// rules: Regelversion des Spiels. Fehlt sie, gilt die alte Reihenfolge: On Fire sofort, noch vor dem Ball des Mitspielers.
// Laufende Spiele von frueher muessen damit genau so nachgespielt werden wie damals
export type KnechtConfig = {
  playerCounts: [number, number];
  startTeamIndex: TeamIndex;
  rules?: number;
};

// Ab Version 2: erst werfen beide ihren Ball (Bombe moeglich, Becher werden abgeraeumt), dann On Fire bis zum Fehlwurf,
// dann Balls Back, dann die Wuerfe aus dem Nachwurf
export const KNECHT_RULES = 2;

// Einstellungen eines Spiels. Die Regelversion nur, wenn das Spiel eine hat
type Lineup = { players: unknown[] };
export const getKnechtConfig = (
  sides: [Lineup, Lineup],
  startSide: TeamIndex | null,
  rules?: number,
): KnechtConfig => ({
  playerCounts: [sides[0].players.length, sides[1].players.length],
  startTeamIndex: startSide ?? 0,
  ...(rules && { rules }),
});

export type ThrowOutcome = "hit" | "miss" | "airball";

// time: Serverzeit (serverClock.ts), zugleich Schluessel der Aktion. clock: "local" ist die Uhr des Handys ohne Abgleich
export type KnechtAction = { clock?: "server" | "local" } & (
  | {
      type: "throw";
      player: number;
      outcome: ThrowOutcome;
      cup?: number;
      bouncer?: boolean;
      extraCups?: number[];
      time: number;
      spot?: { x: number; y: number };
      edge?: EdgeHit;
      touches?: BallTouch[];
      side?: "links" | "rechts";
      offTable?: boolean;
      timing?: ThrowTiming;
    } // side: Airball, offTable: Nullwurf "Vom Tisch"
  | {
      type: "trickshot";
      player: number;
      catcher: number;
      time: number;
      spot?: { x: number; y: number };
      edge?: EdgeHit;
      touches?: BallTouch[];
      timing?: ThrowTiming;
    } // player hat verfehlt, catcher wirft den Trickshot
  | { type: "reRack"; time: number }
  | { type: "turnStart"; time: number } // frueher in Knecht Pro ("Zug starten"), nur noch in aelteren Spielen
  // Ellenbogen ueber der Tischkante (Schiedsrichter): 1. Call je Person gelb, ab dem 2. rot mit Strafbecher
  | {
      type: "elbow";
      team: TeamIndex;
      player: number;
      cups: number[];
      time: number;
      card?: "yellow" | "red";
      reason?: string;
    }
  | { type: "deathcup"; player: number; time: number; timing?: ThrowTiming }
  | {
      type: "ownCup";
      team: TeamIndex;
      player: number;
      cups: number[];
      time: number;
    }
);

export type Rack = { hit: number[]; pending: number[] };

export type Credit = {
  teamIndex: TeamIndex;
  playerIndex: number;
  points: number;
};

export type KnechtMarker = {
  kind: "reRack" | "nachwurf" | "overtime" | "turnStart";
  teamIndex: TeamIndex;
  afterTurnIndex: number; // Marker steht zwischen Turn afterTurnIndex-1 und afterTurnIndex
  time: number;
};

export type BannerEvent =
  | "heating-up"
  | "on-fire"
  | "bomb"
  | "ballsback"
  | "nachwurf"
  | "overtime"
  | "deathcup"
  | "win"
  | null;

export type EndReason =
  "cleared" | "doubleLastCup" | "nachwurfDouble" | "deathcup";

type Landing = {
  cup: number;
  extras: number[];
  turnIndex: number;
  ball: number;
  bouncer: boolean;
};

type Ball = {
  owner: number; // wem der Ball gehoert (fuer die freie Wurfreihenfolge)
  resolved: boolean; // erster echter Wurf (Treffer/Fehlwurf) ist gefallen
  lockedPlayer: number | null; // On Fire / Trickshot / Nachwurf: wer als naechstes werfen muss
};

type Round = {
  ballsDone: number;
  owners: number[]; // Besitzer je Ball dieser Runde
  current: Ball | null; // null = der naechste Wurf eroeffnet einen neuen Ball
  ballHits: boolean[]; // Ergebnis je Ball (fuer Balls Back)
  landings: Landing[];
  ballsBack: boolean; // Runde entstand durch Balls Back (kein Re-Rack)
  throwCount: number;
  ballCount: number; // Baelle dieser Runde (im Nachwurf nur die noch lebenden)
  fixedOwners: number[] | null; // Nachwurf ab Runde 2: wer welchen Ball wirft
  throwsLeft: number[] | null; // Nachwurf ab Runde 2: offene Wuerfe je Ball, diese Runde mitgezaehlt
  fireRun?: { player: number; open: boolean }; // Runde ist der On-Fire-Lauf dieses Spielers (open: bis zum Fehlwurf). Nur neue Reihenfolge
};

export type KnechtState = {
  config: KnechtConfig;
  racks: [Rack, Rack];
  turns: Turn[];
  credits: Credit[][]; // je Turn: wer wie viele Punkte bekommt
  markers: KnechtMarker[];
  activeTeamIndex: TeamIndex;
  round: Round;
  nachwurfTeamIndex: TeamIndex | null; // Gentleman's Rule laeuft fuer dieses Team
  cleared: [boolean, boolean]; // Team hat in dieser Phase alle Gegnerbecher getroffen
  decider: { teamIndex: TeamIndex; cup: number } | null; // letzter Becher getroffen, weitere Baelle dieser Runde nur noch darauf
  reRacksLeft: [number, number];
  overtimeCount: number;
  streaks: [number[], number[]];
  // Nur neue Reihenfolge (rules >= 2): gemerkte On-Fire-Laeufe des Teams am Zug, in der Reihenfolge, in der sie verdient wurden,
  // und was erst nach diesen Laeufen dran ist: Balls Back und die Wuerfe aus dem Nachwurf
  fireRuns?: number[];
  afterFireRuns?: {
    ballsBack: boolean;
    owners: number[];
    throwsLeft: number[];
  } | null;
  status: "playing" | "over";
  winnerTeamIndex: TeamIndex | null;
  endReason: EndReason | null;
  victoryBonus: number; // Siegpunkt(e) bei sonst punktgleichem Ende
  banner: BannerEvent; // wichtigstes Ereignis der letzten Aktion (Banner)
  events: NonNullable<BannerEvent>[]; // alle Ereignisse der letzten Aktion in zeitlicher Reihenfolge (Animationen)
  elbowCalls: [number[], number[]]; // Ellenbogen-Calls je Team und Spieler
};

export class KnechtRuleError extends Error {}

// ─── Hilfsfunktionen ───
export const cupIndexOf = (row: number, position: number) =>
  ((row - 1) * row) / 2 + (position - 1);

export const CUP_ROWS = [1, 2, 3, 4].map((row) =>
  Array.from({ length: row }, (_, i) => cupIndexOf(row, i + 1)),
);

export const isHitTurnType = (type: Turn["type"]) =>
  type === "hit" ||
  type === "bouncer" ||
  type === "bomb" ||
  type === "ballsback" ||
  type === "lastCup" ||
  type === "onfire";

// Wurf des Faengers nach einem Trickshot-Fang (previous = Eintrag davor)
export const isTrickshotThrow = (turn: Turn, previous?: Turn) =>
  previous?.type === "trickshot" &&
  previous.teamIndex === turn.teamIndex &&
  ((previous.data ?? {}) as Record<string, unknown>).catcherIndex ===
    turn.playerIndex;

// Gefangen, aber noch nicht geworfen: der naechste Wurf ist der Trickshot des Faengers (eigene Becher und Karten zaehlen nicht dazwischen)
export const isTrickshotOpen = (state: KnechtState) => {
  const last = state.turns.findLast(
    (turn) => turn.type !== "owncup" && turn.type !== "penalty",
  );
  return (
    state.status === "playing" &&
    last?.type === "trickshot" &&
    last.teamIndex === state.activeTeamIndex &&
    typeof state.round.current?.lockedPlayer === "number"
  );
};

// "Vom Tisch": Nullwurf, der nach Kante oder Tisch (oder beim Trickshot) hinten vom Tisch ging. Kein Airball
export const isOffTable = ({ type, data }: Pick<Turn, "type" | "data">) =>
  type === "miss" && "offTable" in data && !!data.offTable;

// Trickshot ohne Beruehrung hinten hinaus: heisst "Airball", zaehlt aber nur als Nullwurf (nicht fuer die Shots)
export const isTrickshotOver = (turn: Turn, previous?: Turn) =>
  isOffTable(turn) &&
  !("edge" in turn.data && turn.data.edge) &&
  !("touches" in turn.data && turn.data.touches) &&
  isTrickshotThrow(turn, previous);

// Airball beim Trickshot (nur aeltere Eintraege, heute "Vom Tisch"): zaehlt nicht als Wurf (keine Trefferquote, kein Airball fuer die Shots)
export const isTrickshotAirball = (turn: Turn, previous?: Turn) =>
  turn.type === "airball" && isTrickshotThrow(turn, previous);

// Airballs eines Teams, die fuer die Shots zaehlen
export const countAirballs = (turns: Turn[], teamIndex: TeamIndex) =>
  turns.filter(
    (turn, index) =>
      turn.type === "airball" &&
      turn.teamIndex === teamIndex &&
      !isTrickshotAirball(turn, turns[index - 1]),
  ).length;

// On Fire / Heaten Up nur, wenn ein Team mehr als einen Spieler hat (nicht im 1 gegen 1 / Liga)
export const isOnFireEnabled = (state: KnechtState, teamIndex: TeamIndex) =>
  state.config.playerCounts[teamIndex] > 1;

export const getStandingCups = (rack: Rack) => {
  const taken = new Set([...rack.hit, ...rack.pending]);
  return Array.from({ length: CUP_COUNT }, (_, i) => i).filter(
    (cup) => !taken.has(cup),
  );
};

const sorted = (cups: number[]) => [...cups].sort((a, b) => a - b);

const rackFromStanding = (standing: number[]): Rack => ({
  hit: Array.from({ length: CUP_COUNT }, (_, i) => i).filter(
    (cup) => !standing.includes(cup),
  ),
  pending: [],
});

const enemyOf = (teamIndex: TeamIndex): TeamIndex => (teamIndex ? 0 : 1);

const perPlayer = (
  { playerCounts }: KnechtConfig,
  value: number,
): [number[], number[]] => [
  Array<number>(playerCounts[0]).fill(value),
  Array<number>(playerCounts[1]).fill(value),
];

const newRound = (
  ballsBack = false,
  fixedOwners: number[] | null = null,
  throwsLeft: number[] | null = null,
): Round => ({
  ballsDone: 0,
  owners: [],
  current: null,
  ballHits: [],
  landings: [],
  ballsBack,
  throwCount: 0,
  ballCount: fixedOwners?.length ?? BALLS_PER_ROUND,
  fixedOwners,
  throwsLeft,
});

// Neue Reihenfolge: On Fire erst, wenn auch der Mitspieler geworfen hat
export const isPartnerFirst = (config: KnechtConfig) =>
  (config.rules ?? 1) >= KNECHT_RULES;

export const createInitialState = (config: KnechtConfig): KnechtState => ({
  config,
  racks: [
    { hit: [], pending: [] },
    { hit: [], pending: [] },
  ],
  turns: [],
  credits: [],
  markers: [],
  activeTeamIndex: config.startTeamIndex,
  round: newRound(),
  nachwurfTeamIndex: null,
  cleared: [false, false],
  decider: null,
  reRacksLeft: [RE_RACKS_PER_TEAM, RE_RACKS_PER_TEAM],
  overtimeCount: 0,
  streaks: perPlayer(config, 0),
  ...(isPartnerFirst(config) && { fireRuns: [], afterFireRuns: null }),
  elbowCalls: perPlayer(config, 0),
  status: "playing",
  winnerTeamIndex: null,
  endReason: null,
  victoryBonus: 0,
  banner: null,
  events: [],
});

export const cloneState = (state: KnechtState): KnechtState =>
  structuredClone(state);

// ─── Abfragen fuer die Oberflaeche ───
export const getTargetRack = (state: KnechtState) =>
  state.racks[enemyOf(state.activeTeamIndex)];

// Wer darf den naechsten Wurf machen? Freie Reihenfolge: jeder, der in dieser Runde noch keinen Ball hatte.
export const getAllowedThrowers = (state: KnechtState): number[] => {
  if (state.status !== "playing") return [];
  const { round } = state;
  if (
    round.current?.lockedPlayer !== null &&
    round.current?.lockedPlayer !== undefined
  )
    return [round.current.lockedPlayer];
  if (round.current) return [round.current.owner];
  // Nachwurf: jeder noch lebende Ball gehoert fest seinem Werfer
  if (round.fixedOwners) return [round.fixedOwners[round.ballsDone]!];

  const playerCount = state.config.playerCounts[state.activeTeamIndex];
  const all = Array.from({ length: playerCount }, (_, i) => i);
  if (playerCount === 1) return all;
  const free = all.filter((player) => !round.owners.includes(player));
  return free.length > 0 ? free : all;
};

// Wer kann gerade einen Ball in der Hand haben? Alle, die werfen duerfen, und wer seinen Ball dieser Runde noch vor sich
// hat (2 gegen 2: beide gleichzeitig, auch waehrend der Mitspieler On Fire weiterwirft).
export const canHoldBall = (state: KnechtState, player: number): boolean => {
  if (state.status !== "playing") return false;
  if (getAllowedThrowers(state).includes(player)) return true;
  const { round } = state;
  const opened = round.ballsDone + (round.current ? 1 : 0);
  if (round.fixedOwners)
    return round.fixedOwners.slice(opened).includes(player);
  return (
    opened < round.ballCount &&
    player < state.config.playerCounts[state.activeTeamIndex] &&
    !round.owners.includes(player)
  );
};

// Spieler, die in dieser Runde schon geworfen haben (fuer das Ausgrauen)
export const getPlayersDone = (state: KnechtState): number[] =>
  state.config.playerCounts[state.activeTeamIndex] > 1
    ? state.round.owners.filter((owner) => owner !== state.round.current?.owner)
    : [];

const isSecondBallFirstThrow = (state: KnechtState) =>
  state.round.ballsDone === 1 &&
  (!state.round.current || !state.round.current.resolved);

// Bombe: der zweite Ball landet im Becher, in dem schon der erste Ball dieser Runde liegt (auch im Nachwurf)
export const getBombTargets = (state: KnechtState): number[] => {
  if (!isSecondBallFirstThrow(state) || state.decider) return [];
  const pending = new Set(getTargetRack(state).pending);
  return state.round.landings
    .filter((landing) => landing.ball === 0 && pending.has(landing.cup))
    .map((landing) => landing.cup);
};

// Becher, die bei einem Treffer angetippt werden duerfen
export const getHittableCups = (state: KnechtState): number[] => {
  if (state.status !== "playing") return [];
  if (state.decider?.teamIndex === state.activeTeamIndex)
    return [state.decider.cup];
  return sorted([
    ...getStandingCups(getTargetRack(state)),
    ...getBombTargets(state),
  ]);
};

// Becher, auf die gerade gezielt wird (Mitte fuer die Fehlwurf-Felder): die stehenden, am Ende der letzte getroffene
export const getAimedCups = (state: KnechtState): number[] => {
  const standing = getStandingCups(getTargetRack(state));
  return standing.length || !state.decider ? standing : [state.decider.cup];
};

export type HitPreview = {
  type: Turn["type"];
  extrasNeeded: number;
  extraCandidates: number[];
};

// Was ein Treffer auf diesen Becher waere und wie viele Zusatzbecher der Werfer noch waehlen muss.
// Zusatzbecher nehmen nie den letzten Becher: der muss einzeln getroffen werden.
export const previewHit = (
  state: KnechtState,
  cup: number,
  bouncer = false,
  player = getAllowedThrowers(state)[0] ?? 0,
): HitPreview => {
  const rack = getTargetRack(state);
  const standing = getStandingCups(rack);

  if (
    state.decider?.teamIndex === state.activeTeamIndex &&
    cup === state.decider.cup
  )
    return { type: "lastCup", extrasNeeded: 0, extraCandidates: [] };

  if (getBombTargets(state).includes(cup)) {
    const partner = state.round.landings.find(
      (landing) => landing.ball === 0 && landing.cup === cup,
    )!;
    const alreadyTaken = 1 + partner.extras.length;
    // Jeder Bouncer der beiden Baelle bringt einen Becher extra (Bombe mit Bouncer = 4 Becher)
    const wanted = BOMB_CUPS + (partner.bouncer ? 1 : 0) + (bouncer ? 1 : 0);
    const extrasNeeded = Math.min(
      Math.max(0, wanted - alreadyTaken),
      Math.max(0, standing.length - 1),
    );
    return { type: "bomb", extrasNeeded, extraCandidates: standing };
  }

  const standingAfter = standing.filter((other) => other !== cup);
  if (standingAfter.length === 0)
    return { type: "lastCup", extrasNeeded: 0, extraCandidates: [] };

  const extrasNeeded = bouncer ? Math.min(1, standingAfter.length - 1) : 0;
  return {
    type: getHitType(state, bouncer, player),
    extrasNeeded,
    extraCandidates: standingAfter,
  };
};

// Beschriftung eines normalen Treffers (ohne letzten Becher und ohne Bombe)
const getHitType = (
  state: KnechtState,
  bouncer: boolean,
  player: number,
): Turn["type"] => {
  // On-Fire-Lauf: jeder Treffer zaehlt dazu
  if (state.round.fireRun?.open) return "onfire";
  // Balls Back und On Fire gelten auch im Nachwurf
  if (isSecondBallFirstThrow(state) && state.round.ballHits[0])
    return "ballsback";
  if (
    isOnFireEnabled(state, state.activeTeamIndex) &&
    (state.streaks[state.activeTeamIndex][player] ?? 0) >= 2
  )
    return "onfire";
  return bouncer ? "bouncer" : "hit";
};

export const canReRack = (state: KnechtState): boolean => {
  if (
    state.status !== "playing" ||
    state.round.throwCount > 0 ||
    state.round.ballsBack ||
    state.round.fireRun
  )
    return false;
  if (state.reRacksLeft[state.activeTeamIndex] <= 0) return false;
  const standing = getStandingCups(getTargetRack(state));
  const formation = RE_RACK_FORMATIONS[standing.length];
  if (!formation) return false;
  return formation.join() !== standing.join();
};

export const getBallNumber = (state: KnechtState) =>
  Math.min(state.round.ballsDone + 1, state.round.ballCount);

const isBallsBackRound = (round: Round) =>
  round.ballHits.length === BALLS_PER_ROUND &&
  round.ballHits.every((hit) => hit);

// Nachwurf: offene Wuerfe je Ball nach den bisherigen Wuerfen dieser Runde. Jeder Treffer bringt den Ball zurueck
// (Gentleman's Rule), treffen beide Baelle einer Runde, kommt durch Balls Back je ein Wurf dazu.
const getOpenThrows = (round: Round) =>
  Array.from(
    { length: round.ballCount },
    (_, ball) =>
      (round.throwsLeft?.[ball] ?? 1) -
      (ball < round.ballsDone ? 1 : 0) +
      (round.ballHits[ball] ? 1 : 0) +
      (isBallsBackRound(round) ? 1 : 0),
  );

// Offene Wuerfe des Teams im Nachwurf (fuer die Anzeige). Nach dem letzten Becher zaehlen nur noch die Baelle dieser Runde.
// Ein On-Fire-Lauf zaehlt als ein Wurf.
export const getNachwurfThrowsLeft = (state: KnechtState) => {
  if (state.decider) return state.round.ballCount - state.round.ballsDone;
  const open = state.round.fireRun
    ? [1, ...(state.afterFireRuns?.throwsLeft ?? [])]
    : getOpenThrows(state.round);
  return open.reduce((sum, count) => sum + count, state.fireRuns?.length ?? 0);
};

// Wirft dieser Spieler gerade On Fire weiter? (alte Reihenfolge: gleicher Ball, neue: eigener Lauf)
export const isFireRunOf = (
  state: KnechtState,
  teamIndex: TeamIndex,
  player: number,
) => {
  if (state.status !== "playing" || state.activeTeamIndex !== teamIndex)
    return false;
  const { fireRun, current } = state.round;
  if (fireRun) return fireRun.open && fireRun.player === player;
  return (
    !isPartnerFirst(state.config) &&
    current?.lockedPlayer === player &&
    isOnFireEnabled(state, teamIndex) &&
    (state.streaks[teamIndex][player] ?? 0) >= 3
  );
};

// Serie fuer die Anzeige am Namen, auch waehrend das andere Team wirft. Ein gemerkter Lauf ist immer On Fire
export const getFireState = (
  state: KnechtState,
  teamIndex: TeamIndex,
  player: number,
): "on-fire" | "heating-up" | null => {
  // Alle Becher geraeumt: die Serie bringt nichts mehr, "On Fire" waere irrefuehrend
  if (
    state.status !== "playing" ||
    !isOnFireEnabled(state, teamIndex) ||
    state.cleared[teamIndex]
  )
    return null;
  const streak = state.streaks[teamIndex][player] ?? 0;
  const banked =
    state.activeTeamIndex === teamIndex && !!state.fireRuns?.includes(player);
  if (streak >= 3 || banked || isFireRunOf(state, teamIndex, player))
    return "on-fire";
  return streak === 2 ? "heating-up" : null;
};

export type OpenThrow = "trickshot" | "ballsback" | "onfire" | "nachwurf";

// Offene Wuerfe eines Spielers in Wurfreihenfolge (Symbole am Spieler). Der normale Wurf eines Zugs steht nicht drin.
// Darf den naechsten Ball noch jeder werfen (3 oder 4 Spieler), steht er bei jedem, der darf.
// Aeltere Spiele: Balls Back im Nachwurf zaehlt dort zu den Nachwuerfen.
export const getPlayerOpenThrows = (
  state: KnechtState,
  teamIndex: TeamIndex,
  player: number,
): OpenThrow[] => {
  if (state.status !== "playing" || state.activeTeamIndex !== teamIndex)
    return [];
  const { round } = state;
  const list: OpenThrow[] = [];
  const kind: OpenThrow | null = round.ballsBack
    ? "ballsback"
    : state.nachwurfTeamIndex !== null
      ? "nachwurf"
      : null;
  const add = (type: OpenThrow | null, count = 1) => {
    if (type) for (let index = 0; index < count; index++) list.push(type);
  };

  // 1. Baelle dieser Runde: der angefangene, dann die noch nicht geworfenen
  const { current } = round;
  if (current && !round.fireRun?.open) {
    if (isFireRunOf(state, teamIndex, player)) add("onfire");
    else if (isTrickshotOpen(state)) {
      if (current.lockedPlayer === player) add("trickshot");
    } else if (current.owner === player && !current.resolved) add(kind);
  }
  if (round.fireRun?.open && round.fireRun.player === player) add("onfire");
  if (!round.fireRun) {
    const opened = round.ballsDone + (current ? 1 : 0);
    const waiting = round.ballCount - opened;
    if (round.fixedOwners)
      add(
        kind,
        round.fixedOwners.slice(opened).filter((owner) => owner === player)
          .length,
      );
    else if (state.config.playerCounts[teamIndex] === 1) add(kind, waiting);
    else if (waiting > 0 && !round.owners.includes(player)) add(kind);
  }
  if (state.decider) return list;

  // 2. gemerkte On-Fire-Laeufe
  add(
    "onfire",
    state.fireRuns?.filter((entry) => entry === player).length ?? 0,
  );

  // 3. Balls Back und weitere Wuerfe aus dem Nachwurf
  const ballsBackNext = !!round.fireRun && !!state.afterFireRuns?.ballsBack;
  if (state.nachwurfTeamIndex === null) add(ballsBackNext ? "ballsback" : null);
  else {
    const rest = round.fireRun
      ? {
          owners: state.afterFireRuns?.owners ?? [],
          throwsLeft: state.afterFireRuns?.throwsLeft ?? [],
        }
      : {
          owners: round.fixedOwners ?? round.owners,
          throwsLeft: getOpenThrows(round).map(
            (count, ball) => count - (ball >= round.ballsDone ? 1 : 0),
          ),
        };
    rest.owners.forEach((owner, ball) => {
      if (owner !== player) return;
      if (ballsBackNext) add("ballsback");
      add("nachwurf", rest.throwsLeft[ball]! - (ballsBackNext ? 1 : 0));
    });
  }
  return list;
};

// ─── Punkte ───
export const getPlayerPoints = (state: KnechtState): number[][] => {
  const points = perPlayer(state.config, 0);
  state.credits.forEach((credits) =>
    credits.forEach((credit) => {
      points[credit.teamIndex][credit.playerIndex]! += credit.points;
    }),
  );
  return points.map((team) =>
    team.map((value) => Math.round(value * 1000) / 1000),
  );
};

// Endstand zum Speichern: halbe Treffer (Bombe, eigene Becher) bleiben erhalten. Nur bei Dritteln (3er-Teams)
// gleicht der Spieler mit den meisten Treffern das letzte Tausendstel aus, damit die Teamsumme genau stimmt.
export const getFinalPlayerPoints = (state: KnechtState): number[][] => {
  const totals = getTeamPoints(state);
  return getPlayerPoints(state).map((team, teamIndex) => {
    const rest =
      Math.round(
        (totals[teamIndex as TeamIndex] -
          team.reduce((sum, value) => sum + value, 0)) *
          1000,
      ) / 1000;
    const top = team.indexOf(Math.max(...team));
    return rest
      ? team.map((value, index) =>
          index === top ? Math.round((value + rest) * 1000) / 1000 : value,
        )
      : team;
  });
};

// Bombe: Die ersten 3 Becher gehen je zur Haelfte an beide Werfer, ein Bouncer-Becher extra an den, der gebounct hat.
// total = Becher beider Baelle zusammen, first = Werfer des ersten Balls, second = Werfer der Bombe
export const splitBomb = (
  total: number,
  firstBouncer: boolean,
  secondBouncer: boolean,
) => {
  const base = Math.min(total, BOMB_CUPS);
  const firstBonus = firstBouncer ? Math.min(1, total - base) : 0;
  const secondBonus = secondBouncer
    ? Math.min(1, total - base - firstBonus)
    : 0;
  return { first: base / 2 + firstBonus, second: base / 2 + secondBonus };
};

export const getTeamPoints = (state: KnechtState): [number, number] => {
  const points: [number, number] = [0, 0];
  state.credits.forEach((credits) =>
    credits.forEach((credit) => {
      points[credit.teamIndex] += credit.points;
    }),
  );
  return points.map((value) => Math.round(value * 1000) / 1000) as [
    number,
    number,
  ];
};

export const getTurnPoints = (state: KnechtState, turnIndex: number) =>
  Math.round(
    (state.credits[turnIndex] ?? []).reduce(
      (sum, credit) => sum + credit.points,
      0,
    ) * 1000,
  ) / 1000;

// ─── Aktionen anwenden ───
const fail = (message: string): never => {
  throw new KnechtRuleError(message);
};

const pushTurn = (
  state: KnechtState,
  turn: Omit<Turn, "time">,
  time: number,
  credits: Credit[],
) => {
  state.turns.push({ ...turn, time } as Turn);
  state.credits.push(credits);
  return state.turns.length - 1;
};

const commitPending = (state: KnechtState) => {
  state.racks.forEach((rack) => {
    rack.hit = sorted([...new Set([...rack.hit, ...rack.pending])]);
    rack.pending = [];
  });
};

// Bleibt nur ein Becher stehen, kommt er an die Pyramidenspitze. Wie beim Re-Rack erst, wenn das werfende Team
// wieder neu am Zug ist (der Gegner hatte die Baelle), nie innerhalb eines Zugs: nicht bei Balls Back, nicht in
// weiteren Runden des Nachwurfs und nicht, wenn der Gegner waehrenddessen einen eigenen Becher verliert.
const moveLastCupToTip = (rack: Rack) => {
  const standing = getStandingCups(rack);
  if (standing.length === 1 && standing[0] !== 0 && rack.pending.length === 0)
    Object.assign(rack, rackFromStanding([0]));
};

const resetStreaks = (state: KnechtState) => {
  state.streaks = perPlayer(state.config, 0);
};

// Gemerkte Laeufe verfallen mit dem Zug: letzter Becher, Nachwurf des Gegners, Verlaengerung, Spielende
const dropFireRuns = (state: KnechtState) => {
  if (!isPartnerFirst(state.config)) return;
  state.fireRuns = [];
  state.afterFireRuns = null;
};

const startRound = (
  state: KnechtState,
  teamIndex: TeamIndex,
  ballsBack = false,
  fixedOwners: number[] | null = null,
  throwsLeft: number[] | null = null,
) => {
  commitPending(state);
  // Neuer Zug: die Baelle wechseln zum anderen Team (Balls Back und Nachwurf-Runden bleiben im Zug)
  const newTurn = state.activeTeamIndex !== teamIndex;
  // Serien laufen je Spieler ueber die Zuege weiter: sie enden erst mit einem eigenen Fehlwurf
  // (oder mit der Verlaengerung), nicht wenn das andere Team wirft
  state.activeTeamIndex = teamIndex;
  state.round = newRound(ballsBack, fixedOwners, throwsLeft);
  state.decider = null;
  if (newTurn) {
    dropFireRuns(state);
    moveLastCupToTip(state.racks[enemyOf(teamIndex)]);
  }
};

const finish = (
  state: KnechtState,
  winnerTeamIndex: TeamIndex,
  reason: EndReason,
) => {
  commitPending(state);
  state.status = "over";
  state.winnerTeamIndex = winnerTeamIndex;
  state.endReason = reason;
  state.round.current = null;
  state.decider = null;
  dropFireRuns(state);
  if (
    !state.banner ||
    state.banner === "heating-up" ||
    state.banner === "on-fire"
  )
    state.banner = reason === "deathcup" ? "deathcup" : "win";
  if (reason !== "deathcup") state.events.push("win");
  addVictoryBonus(state);
};

// Die Seite ermittelt den Sieger ueberall ueber die Punktesumme. Endet ein Spiel trotzdem
// punktgleich (z.B. Deathcup oder Doppeltreffer im Nachwurf), bekommt der Sieger einen Siegpunkt.
const addVictoryBonus = (state: KnechtState) => {
  const winner = state.winnerTeamIndex!;
  const points = getTeamPoints(state);
  if (points[winner] > points[enemyOf(winner)]) return;

  const bonus =
    Math.round((points[enemyOf(winner)] - points[winner] + 1) * 1000) / 1000;
  const lastTurnIndex = state.turns.length - 1;
  const lastTurn = state.turns[lastTurnIndex]!;
  const playerCount = state.config.playerCounts[winner];
  const credits =
    lastTurn.teamIndex === winner && lastTurn.type !== "owncup"
      ? [
          {
            teamIndex: winner,
            playerIndex: lastTurn.playerIndex,
            points: bonus,
          },
        ]
      : Array.from({ length: playerCount }, (_, playerIndex) => ({
          teamIndex: winner,
          playerIndex,
          points: bonus / playerCount,
        }));
  state.credits[lastTurnIndex]!.push(...credits);
  state.victoryBonus = bonus;
};

// Verlaengerung 2x3 Becher ohne Re-Racks. Es beginnt das Team, das zuerst abgeraeumt (vorgelegt) hat.
const startOvertime = (
  state: KnechtState,
  startTeamIndex: TeamIndex,
  time: number,
) => {
  state.overtimeCount++;
  state.racks = [
    rackFromStanding(OVERTIME_FORMATION),
    rackFromStanding(OVERTIME_FORMATION),
  ];
  state.reRacksLeft = [0, 0];
  state.cleared = [false, false];
  state.nachwurfTeamIndex = null;
  resetStreaks(state);
  dropFireRuns(state);
  state.markers.push({
    kind: "overtime",
    teamIndex: startTeamIndex,
    afterTurnIndex: state.turns.length,
    time,
  });
  startRound(state, startTeamIndex);
  state.banner = "overtime";
  state.events.push("overtime");
};

const startNachwurf = (
  state: KnechtState,
  nachwurfTeam: TeamIndex,
  time: number,
) => {
  dropFireRuns(state);
  startRound(state, nachwurfTeam);
  state.nachwurfTeamIndex = nachwurfTeam;
  state.markers.push({
    kind: "nachwurf",
    teamIndex: nachwurfTeam,
    afterTurnIndex: state.turns.length,
    time,
  });
  state.banner = "nachwurf";
  state.events.push("nachwurf");
};

const endNachwurf = (state: KnechtState, time: number) => {
  const nachwurfTeam = state.nachwurfTeamIndex!;
  if (state.cleared[nachwurfTeam])
    startOvertime(state, enemyOf(nachwurfTeam), time);
  else finish(state, enemyOf(nachwurfTeam), "cleared");
};

const announceBallsBack = (state: KnechtState) => {
  if (state.banner !== "bomb") state.banner = "ballsback";
  state.events.push("ballsback");
};

// Neue Reihenfolge: haben beide geworfen, erst die gemerkten On-Fire-Laeufe, dann Balls Back, dann der Rest des Nachwurfs.
// Jeder Lauf ist eine eigene Runde mit einem Ball. Nach dem letzten Becher verfallen alle offenen Wuerfe.
const endRoundPartnerFirst = (state: KnechtState, time: number) => {
  const team = state.activeTeamIndex;
  const { round } = state;
  const nachwurf = state.nachwurfTeamIndex !== null;
  if (state.cleared[team])
    return nachwurf
      ? endNachwurf(state, time)
      : startNachwurf(state, enemyOf(team), time);

  // Treffer im Lauf bringen keine weiteren Wuerfe, die offenen liegen schon in afterFireRuns
  if (!round.fireRun) {
    const open = nachwurf ? getOpenThrows(round) : [];
    const alive = round.owners
      .map((_, ball) => ball)
      .filter((ball) => open[ball]! > 0);
    state.afterFireRuns = {
      ballsBack: isBallsBackRound(round),
      owners: alive.map((ball) => round.owners[ball]!),
      throwsLeft: alive.map((ball) => open[ball]!),
    };
  }

  const player = state.fireRuns!.shift();
  if (player !== undefined) {
    startRound(state, team, false, [player]);
    state.round.fireRun = { player, open: true };
    return;
  }

  const rest = state.afterFireRuns!;
  state.afterFireRuns = null;
  if (rest.ballsBack) announceBallsBack(state);
  if (!nachwurf)
    return startRound(
      state,
      rest.ballsBack ? team : enemyOf(team),
      rest.ballsBack,
    );
  if (!rest.owners.length) return endNachwurf(state, time);
  startRound(state, team, rest.ballsBack, rest.owners, rest.throwsLeft);
};

const endRound = (state: KnechtState, time: number) => {
  if (isPartnerFirst(state.config)) return endRoundPartnerFirst(state, time);
  const team = state.activeTeamIndex;

  // Gentleman's Rule: jeder Treffer bringt einen weiteren Wurf, Balls Back stapelt je einen dazu (Becher werden
  // zwischen den Runden abgeraeumt). Ohne offenen Wurf oder nach dem letzten Becher ist Schluss.
  if (state.nachwurfTeamIndex !== null) {
    const { owners } = state.round;
    const open = getOpenThrows(state.round);
    const alive = owners
      .map((_, ball) => ball)
      .filter((ball) => open[ball]! > 0);
    if (state.cleared[team] || !alive.length) return endNachwurf(state, time);
    if (isBallsBackRound(state.round)) announceBallsBack(state);
    startRound(
      state,
      team,
      false,
      alive.map((ball) => owners[ball]!),
      alive.map((ball) => open[ball]!),
    );
    return;
  }

  // Alle Gegnerbecher getroffen -> Gentleman's Rule fuer den Gegner
  if (state.cleared[team]) return startNachwurf(state, enemyOf(team), time);

  if (isBallsBackRound(state.round)) {
    announceBallsBack(state);
    startRound(state, team, true);
    return;
  }

  startRound(state, enemyOf(team));
};

const endBall = (state: KnechtState, time: number) => {
  state.round.current = null;
  state.round.ballsDone++;
  if (state.round.ballsDone >= state.round.ballCount) endRound(state, time);
};

const openBall = (state: KnechtState, player: number) => {
  if (!getAllowedThrowers(state).includes(player))
    fail("Dieser Spieler ist gerade nicht am Wurf");
  if (!state.round.current) {
    state.round.current = {
      owner: player,
      resolved: false,
      lockedPlayer: null,
    };
    state.round.owners.push(player);
  }
  return state.round.current;
};

// Neue Reihenfolge: ab dem 3. Treffer in Folge wird ein On-Fire-Lauf gemerkt, je Spieler hoechstens einer
const bankFireRun = (state: KnechtState, player: number) => {
  if (
    !isOnFireEnabled(state, state.activeTeamIndex) ||
    state.streaks[state.activeTeamIndex][player]! < 3 ||
    state.fireRuns!.includes(player)
  )
    return false;
  state.fireRuns!.push(player);
  return true;
};

const applyThrow = (
  state: KnechtState,
  action: Extract<KnechtAction, { type: "throw" }>,
) => {
  const team = state.activeTeamIndex;
  const enemyRack = state.racks[enemyOf(team)];
  const ballIndex = state.round.ballsDone;
  const onFireEnabled = isOnFireEnabled(state, team);
  const streakBefore = state.streaks[team][action.player] ?? 0;

  if (!getAllowedThrowers(state).includes(action.player))
    fail("Dieser Spieler ist gerade nicht am Wurf");

  // Vor dem Oeffnen des Balls pruefen, sonst gilt der Ball schon als geworfen (Bombe, Balls Back)
  let preview: HitPreview | null = null;
  // Kopie: die Liste kann aus der Oberflaeche kommen (reaktiv) und landet im Spielstand
  const extras = [...(action.extraCups ?? [])];
  if (action.outcome === "hit") {
    if (
      action.cup === undefined ||
      !getHittableCups(state).includes(action.cup)
    )
      fail("Dieser Becher kann nicht getroffen werden");
    preview = previewHit(state, action.cup!, !!action.bouncer, action.player);
    if (extras.length !== preview.extrasNeeded)
      fail(`Es muessen ${preview.extrasNeeded} Zusatzbecher gewaehlt werden`);
    if (
      new Set(extras).size !== extras.length ||
      extras.some(
        (extra) =>
          !preview!.extraCandidates.includes(extra) || extra === action.cup,
      )
    )
      fail("Ungueltiger Zusatzbecher");
  } else if (action.cup !== undefined || extras.length) {
    fail("Ein Fehlwurf hat keinen Becher");
  }

  const ball = openBall(state, action.player);
  state.round.throwCount++;
  if (!ball.resolved) {
    ball.resolved = true;
    state.round.ballHits[ballIndex] = action.outcome === "hit";
  }

  if (!preview) {
    state.streaks[team][action.player] = 0;
    // Nullwurf: Landestelle und Kante, Airball: links oder rechts (nur Statistik, aendert nichts am Spielstand)
    const data =
      action.outcome === "miss"
        ? {
            ...(action.spot && { spot: action.spot }),
            ...(action.edge && { edge: action.edge }),
            ...(action.touches && { touches: action.touches }),
            ...(action.offTable && { offTable: true }),
          }
        : { ...(action.side && { side: action.side }) };
    pushTurn(
      state,
      {
        playerIndex: action.player,
        teamIndex: team,
        type: action.outcome,
        data,
      },
      action.time,
      [],
    );
    return endBall(state, action.time);
  }

  const cup = action.cup!;
  state.streaks[team][action.player] = streakBefore + 1;
  const credit = (points: number): Credit => ({
    teamIndex: team,
    playerIndex: action.player,
    points,
  });

  // Weiterer Ball in den letzten Becher: Sieg ohne Gentleman's Rule
  if (state.decider?.teamIndex === team && cup === state.decider.cup) {
    pushTurn(
      state,
      {
        playerIndex: action.player,
        teamIndex: team,
        type: "lastCup",
        data: { cupIndex: cup, double: true },
      },
      action.time,
      [],
    );
    return finish(
      state,
      team,
      state.nachwurfTeamIndex === team ? "nachwurfDouble" : "doubleLastCup",
    );
  }

  if (preview.type === "bomb") {
    const partner = state.round.landings.find(
      (landing) => landing.ball === 0 && landing.cup === cup,
    )!;
    const bouncer = !!action.bouncer;
    enemyRack.pending.push(...extras);
    const share = splitBomb(
      1 + partner.extras.length + extras.length,
      partner.bouncer,
      bouncer,
    );
    state.credits[partner.turnIndex]!.forEach((entry) => {
      entry.points = share.first;
    });
    const [extra2, extra3, extra4] = extras;
    pushTurn(
      state,
      {
        playerIndex: action.player,
        teamIndex: team,
        type: "bomb",
        data: {
          cupIndex1: cup,
          ...(extra2 !== undefined && { cupIndex2: extra2 }),
          ...(extra3 !== undefined && { cupIndex3: extra3 }),
          ...(extra4 !== undefined && { cupIndex4: extra4 }),
          ...(bouncer && { bouncer }),
        },
      },
      action.time,
      [credit(share.second)],
    );
    state.banner = "bomb";
    state.events.push("bomb");
    if (isPartnerFirst(state.config) && bankFireRun(state, action.player))
      state.events.push("on-fire");
    return endBall(state, action.time);
  }

  enemyRack.pending.push(cup, ...extras);
  const turnIndex = pushTurn(
    state,
    buildHitTurn(
      team,
      action.player,
      preview.type,
      cup,
      extras,
      !!action.bouncer,
    ),
    action.time,
    [credit(1 + extras.length)],
  );
  state.round.landings.push({
    cup,
    extras,
    turnIndex,
    ball: ballIndex,
    bouncer: !!action.bouncer,
  });

  if (preview.type === "lastCup") {
    state.cleared[team] = true;
    state.decider = { teamIndex: team, cup };
  }

  if (isPartnerFirst(state.config)) {
    const running = !!state.round.fireRun?.open;
    const banked =
      !running &&
      preview.type !== "lastCup" &&
      bankFireRun(state, action.player);
    const event =
      preview.type === "lastCup"
        ? null
        : running || banked
          ? "on-fire"
          : onFireEnabled && streakBefore + 1 === 2
            ? "heating-up"
            : null;
    if (event) {
      state.banner = event;
      state.events.push(event);
    }
    if (running && preview.type !== "lastCup") {
      ball.lockedPlayer = action.player;
      return;
    }
    return endBall(state, action.time);
  }

  // Letzter Becher: danach wirft er nicht weiter, also weder Heaten Up noch On Fire melden
  if (onFireEnabled && preview.type !== "lastCup") {
    if (streakBefore + 1 === 2) state.banner = "heating-up";
    if (streakBefore + 1 >= 3) state.banner = "on-fire";
    if (streakBefore + 1 >= 2)
      state.events.push(state.banner as "heating-up" | "on-fire");
  }

  // Alte Reihenfolge: Weiterwerfen nur bei On Fire, auch im Nachwurf: erst On Fire bis zum Fehlwurf, danach die offenen Wuerfe
  // aus Balls Back und Gentleman's Rule (die On-Fire-Treffer selbst bringen keine weiteren).
  // Nach dem letzten Becher endet der Ball immer: den Doppeltreffer darf nur ein anderer Ball werfen.
  const keepsThrowing =
    preview.type !== "lastCup" && onFireEnabled && streakBefore + 1 >= 3;
  if (keepsThrowing && state.status === "playing") {
    ball.lockedPlayer = action.player;
    return;
  }
  endBall(state, action.time);
};

const buildHitTurn = (
  teamIndex: TeamIndex,
  playerIndex: number,
  type: Turn["type"],
  cup: number,
  extras: number[],
  bouncer: boolean,
): Omit<Turn, "time"> => {
  const [extra] = extras;
  const base = { playerIndex, teamIndex, type };
  switch (type) {
    case "bouncer":
      return {
        ...base,
        data: {
          cupIndex1: cup,
          ...(extra !== undefined && { cupIndex2: extra }),
        },
      };
    case "ballsback":
      return {
        ...base,
        data: {
          cupIndex1: cup,
          ...(extra !== undefined && { cupIndex2: extra }),
          ...(bouncer && { bouncer }),
        },
      };
    case "onfire":
      return {
        ...base,
        data: {
          cupIndex: cup,
          ...(extra !== undefined && { cupIndex2: extra }),
          ...(bouncer && { bouncer }),
        },
      };
    case "lastCup":
      return { ...base, data: { cupIndex: cup } };
    default:
      return { ...base, type: "hit", data: { cupIndex: cup } };
  }
};

const applyTrickshot = (
  state: KnechtState,
  action: Extract<KnechtAction, { type: "trickshot" }>,
) => {
  const team = state.activeTeamIndex;
  if (action.catcher < 0 || action.catcher >= state.config.playerCounts[team])
    fail("Unbekannter Faenger");
  const ball = openBall(state, action.player);
  state.round.throwCount++;
  state.streaks[team][action.player] = 0;
  // Ein Trickshot setzt keine Serie fort: der Faenger beginnt eine neue
  state.streaks[team][action.catcher] = 0;
  pushTurn(
    state,
    {
      playerIndex: action.player,
      teamIndex: team,
      type: "trickshot",
      data: {
        catcherIndex: action.catcher,
        ...(action.spot && { spot: action.spot }),
        ...(action.edge && { edge: action.edge }),
        ...(action.touches && { touches: action.touches }),
      },
    },
    action.time,
    [],
  );
  // Der Ball ist noch nicht entschieden: der Faenger wirft ihn erneut
  ball.lockedPlayer = action.catcher;
  // Gefangener Fehlwurf im On-Fire-Lauf: der Lauf ist vorbei, der Faenger wirft noch einmal
  if (state.round.fireRun) state.round.fireRun.open = false;
};

const applyReRack = (
  state: KnechtState,
  action: Extract<KnechtAction, { type: "reRack" }>,
) => {
  if (!canReRack(state)) fail("Re-Rack ist gerade nicht erlaubt");
  const rack = getTargetRack(state);
  Object.assign(
    rack,
    rackFromStanding(RE_RACK_FORMATIONS[getStandingCups(rack).length]!),
  );
  state.reRacksLeft[state.activeTeamIndex]--;
  state.markers.push({
    kind: "reRack",
    teamIndex: state.activeTeamIndex,
    afterTurnIndex: state.turns.length,
    time: action.time,
  });
};

const applyDeathcup = (
  state: KnechtState,
  action: Extract<KnechtAction, { type: "deathcup" }>,
) => {
  const team = state.activeTeamIndex;
  if (!getAllowedThrowers(state).includes(action.player))
    fail("Dieser Spieler ist gerade nicht am Wurf");
  const remaining = getStandingCups(getTargetRack(state));
  getTargetRack(state).pending.push(...remaining);
  pushTurn(
    state,
    {
      playerIndex: action.player,
      teamIndex: team,
      type: "deathcup",
      data: { cups: remaining },
    },
    action.time,
    [{ teamIndex: team, playerIndex: action.player, points: remaining.length }],
  );
  state.banner = "deathcup";
  state.events.push("deathcup");
  finish(state, team, "deathcup");
};

const applyOwnCup = (
  state: KnechtState,
  action: Extract<KnechtAction, { type: "ownCup" }>,
) => {
  const team = action.team;
  if (team !== 0 && team !== 1) fail("Unbekanntes Team");
  if (action.player < 0 || action.player >= state.config.playerCounts[team])
    fail("Unbekannter Spieler");
  const rack = state.racks[team];
  const standing = getStandingCups(rack);
  if (
    action.cups.length === 0 ||
    new Set(action.cups).size !== action.cups.length ||
    action.cups.some((cup) => !standing.includes(cup))
  )
    fail("Diese Becher stehen nicht mehr");

  // Eigene Becher zaehlen als Treffer fuer den Gegner, aufgeteilt auf alle Gegenspieler
  const opponent = enemyOf(team);
  const opponentCount = state.config.playerCounts[opponent];
  const credits = Array.from({ length: opponentCount }, (_, playerIndex) => ({
    teamIndex: opponent,
    playerIndex,
    points: action.cups.length / opponentCount,
  }));
  rack.hit = sorted([...rack.hit, ...action.cups]);
  pushTurn(
    state,
    {
      playerIndex: action.player,
      teamIndex: team,
      type: "owncup",
      data: { cups: sorted(action.cups) },
    },
    action.time,
    credits,
  );

  // Ein einzelner Restbecher kommt erst mit dem naechsten Zug an die Spitze (siehe moveLastCupToTip)
  if (getStandingCups(rack).length === 0)
    ownRackCleared(state, team, action.time);
};

// Verwarnung (gelb) oder Strafbier (rot, ein eigener Becher vom Tisch, zaehlt fuer den Gegner wie ein eigener Becher).
// card und reason waehlt der Schiri bzw. die Spieler (Grund z.B. Ellenbogen-Call, irregulaerer Eingriff ins Spiel).
// Aeltere Eintraege ohne card: der erste Ellenbogen-Call je Person ist gelb, ab dem zweiten rot.
export const isNextElbowRed = (
  state: KnechtState,
  team: TeamIndex,
  player: number,
) => (state.elbowCalls[team]?.[player] ?? 0) >= 1;

const applyElbow = (
  state: KnechtState,
  action: Extract<KnechtAction, { type: "elbow" }>,
) => {
  const team = action.team;
  if (team !== 0 && team !== 1) fail("Unbekanntes Team");
  if (action.player < 0 || action.player >= state.config.playerCounts[team])
    fail("Unbekannter Spieler");
  const red = action.card
    ? action.card === "red"
    : isNextElbowRed(state, team, action.player);
  const rack = state.racks[team];
  const standing = getStandingCups(rack);
  if (!red && action.cups.length) fail("Eine Verwarnung kostet keinen Becher");
  if (red && (action.cups.length !== 1 || !standing.includes(action.cups[0]!)))
    fail("Fuer die rote Karte einen stehenden eigenen Becher waehlen");
  state.elbowCalls[team][action.player]!++;

  if (!red) {
    pushTurn(
      state,
      {
        playerIndex: action.player,
        teamIndex: team,
        type: "penalty",
        data: {
          card: "yellow",
          cups: [],
          ...(action.reason && { reason: action.reason }),
        },
      },
      action.time,
      [],
    );
    return;
  }
  const opponent = enemyOf(team);
  const opponentCount = state.config.playerCounts[opponent];
  const credits = Array.from({ length: opponentCount }, (_, playerIndex) => ({
    teamIndex: opponent,
    playerIndex,
    points: 1 / opponentCount,
  }));
  rack.hit = sorted([...rack.hit, ...action.cups]);
  pushTurn(
    state,
    {
      playerIndex: action.player,
      teamIndex: team,
      type: "penalty",
      data: {
        card: "red",
        cups: [...action.cups],
        ...(action.reason && { reason: action.reason }),
      },
    },
    action.time,
    credits,
  );
  if (getStandingCups(rack).length === 0)
    ownRackCleared(state, team, action.time);
};

// Letzter eigener Becher runtergeworfen: zaehlt als letzter Becher des Gegners, es folgt die Gentleman's Rule.
// Hatten beide Teams damit abgeraeumt, geht es in die Verlaengerung.
const ownRackCleared = (state: KnechtState, team: TeamIndex, time: number) => {
  state.cleared[enemyOf(team)] = true;
  if (state.nachwurfTeamIndex !== null)
    return startOvertime(state, enemyOf(state.nachwurfTeamIndex), time);
  if (state.cleared[team]) return startOvertime(state, team, time);
  startNachwurf(state, team, time);
};

// Wendet eine Aktion direkt auf den Stand an (veraendert ihn). Nach aussen nur ueber applyAction / replay.
const applyActionInPlace = (state: KnechtState, action: KnechtAction) => {
  if (state.status !== "playing") fail("Das Spiel ist bereits vorbei");
  state.banner = null;
  state.events = [];
  const turnsBefore = state.turns.length;
  switch (action.type) {
    case "throw": {
      applyThrow(state, action);
      // Treffer ueber die Kante - die Kante gehoert zum Treffer (nur Statistik)
      // Bouncer: wo der Ball auf dem Tisch aufkam (bounceSpot)
      if (action.outcome === "hit" && (action.edge || action.spot)) {
        const turn = state.turns
          .slice(turnsBefore)
          .find((entry) => entry.type !== "miss" && entry.type !== "airball");
        if (turn)
          turn.data = {
            ...turn.data,
            ...(action.edge && { edge: action.edge }),
            ...(action.spot && { bounceSpot: action.spot }),
            ...(action.touches && { touches: action.touches }),
          } as Turn["data"];
      }
      break;
    }
    case "trickshot":
      applyTrickshot(state, action);
      break;
    case "reRack":
      applyReRack(state, action);
      break;
    case "turnStart":
      state.markers.push({
        kind: "turnStart",
        teamIndex: state.activeTeamIndex,
        afterTurnIndex: state.turns.length,
        time: action.time,
      });
      break;
    case "deathcup":
      applyDeathcup(state, action);
      break;
    case "ownCup":
      applyOwnCup(state, action);
      break;
    case "elbow":
      applyElbow(state, action);
      break;
    default:
      fail("Unbekannte Aktion");
  }
  // Zugzeit gehoert zum Wurf (nur Statistik)
  if ("timing" in action && action.timing && state.turns[turnsBefore])
    state.turns[turnsBefore].timing = { ...action.timing };
};

export const applyAction = (
  state: KnechtState,
  action: KnechtAction,
): KnechtState => {
  if (state.status !== "playing") fail("Das Spiel ist bereits vorbei");
  const next = cloneState(state);
  applyActionInPlace(next, action);
  return next;
};

export type ReplayResult = {
  state: KnechtState;
  error: { index: number; message: string } | null;
};

// Spielt Aktionen ab einem Stand weiter (der Stand selbst bleibt unveraendert). Klont nur einmal,
// dadurch bleibt auch ein langes Spiel schnell. Bei einer ungueltigen Aktion bleibt der Stand davor erhalten.
export const continueReplay = (
  start: KnechtState,
  actions: KnechtAction[],
  indexOffset = 0,
): ReplayResult => {
  const state = cloneState(start);
  for (let index = 0; index < actions.length; index++) {
    try {
      applyActionInPlace(state, actions[index]!);
    } catch (error) {
      // Die fehlerhafte Aktion kann den Stand schon teilweise veraendert haben: Stand davor neu aufbauen
      return {
        state: continueReplay(start, actions.slice(0, index)).state,
        error: {
          index: indexOffset + index,
          message: error instanceof Error ? error.message : String(error),
        },
      };
    }
  }
  return { state, error: null };
};

// Spielt alle Aktionen nach. Bei einer ungueltigen Aktion bleibt der Stand davor erhalten.
export const replay = (
  config: KnechtConfig,
  actions: KnechtAction[],
): ReplayResult => continueReplay(createInitialState(config), actions);

// Ein Turn je Aktion ausser Re-Rack: Index der Aktion zu einem Turn (fuer das Bearbeiten im Verlauf)
export const getActionIndexOfTurn = (
  actions: KnechtAction[],
  turnIndex: number,
) => {
  let turn = -1;
  for (let index = 0; index < actions.length; index++) {
    if (
      actions[index]!.type !== "reRack" &&
      actions[index]!.type !== "turnStart"
    )
      turn++;
    if (turn === turnIndex) return index;
  }
  return -1;
};
