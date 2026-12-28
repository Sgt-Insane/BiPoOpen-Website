import {
  canHoldBall,
  MAX_HOLD_MS,
  type KnechtAction,
  type KnechtState,
  type ThrowTiming,
} from "@bipo/shared";
import { toDeviceTime } from "./serverClock";

// Zugzeit: wer hat ab wann den Ball in der Hand, und wie lange bis zum Wurf? Reine Funktionen, ohne Vue.
//
// - Antippen eines Spielers = Ball in der Hand (HeldBall). Der Wurf nimmt den Ball aus der Hand.
// - Gerechnet wird nur mit der Uhr dieses Handys. Ein Wurf von einem anderen Handy zaehlt ab dem Moment, in dem er hier
//   ankam, und macht den Wert zu einem geschaetzten.
// - Die fertigen Zeiten stehen am Wurf selbst (action.timing). Bearbeiten, Rueckgaengig und Abgleich nehmen sie einfach mit.
// - Ob ein Ball noch in der Hand ist, ergibt sich immer aus dem Spielstand. Nach Rueckgaengig ist er deshalb wieder da.

// Kuerzer haelt niemand den Ball: so schnell nacheinander tippt man nur, wenn der Wurf schon vorbei war (Werfer nachgetragen)
export const MIN_HOLD_MS = 1000;
// Darueber sagt auch ein geschaetzter Wert nichts mehr aus
export const MAX_TIMING_MS = 60 * 60 * 1000;

const KEEP_BALLS = 12;
const KEEP_THROWS = 40;
const KEEP_PAUSES = 20;

// round: Anzahl Wuerfe vor dieser Runde (die Uhr gilt nur fuer diese Runde). caught: Zeit des Fangs (Trickshot-Ball).
// thrown: Zeit des Wurfs, mit dem der Ball weg war. after: Anzahl Eintraege beim Antippen (fuer Rueckgaengig, fehlt beim
// zweiten Ball, der von selbst weiterlaeuft). follows: Zeit des Wurfs, nach dem er weiterlaeuft (weg mit diesem Wurf)
export type HeldBall = {
  team: number;
  player: number;
  since: number;
  round: number;
  caught?: number;
  thrown?: number;
  after?: number;
  follows?: number;
};

export type TurnClock = {
  balls: HeldBall[];
  // Wann dieses Handy einen Wurf gesehen hat. time: Zeit am Wurf (Kennung), exact: hier und sofort eingetragen
  throws: { time: number; at: number; exact: boolean }[];
  pauses: { from: number; to: number | null }[];
  // Korrigiert: Wuerfe vor dieser Stelle werden nachgetragen, der Moment des Wurfs ist nicht mehr bekannt
  correctedUntil: number;
};

type ThrowAction = Extract<
  KnechtAction,
  { type: "throw" | "trickshot" | "deathcup" }
>;

export const createTurnClock = (): TurnClock => ({
  balls: [],
  throws: [],
  pauses: [],
  correctedUntil: 0,
});

export const isThrowAction = (action: KnechtAction): action is ThrowAction =>
  action.type === "throw" ||
  action.type === "trickshot" ||
  action.type === "deathcup";

// Zeit zwischen zwei Momenten ohne die Pausen dazwischen
export const getActiveMs = (
  from: number,
  to: number,
  pauses: TurnClock["pauses"],
) =>
  pauses.reduce(
    (total, pause) =>
      total -
      Math.max(0, Math.min(to, pause.to ?? to) - Math.max(from, pause.from)),
    to - from,
  );

export const setClockPaused = (
  clock: TurnClock,
  paused: boolean,
  time: number,
): TurnClock => {
  const open = clock.pauses.at(-1)?.to === null;
  if (open === paused) return clock;
  return {
    ...clock,
    pauses: paused
      ? [...clock.pauses, { from: time, to: null }].slice(-KEEP_PAUSES)
      : clock.pauses.map((pause) =>
          pause.to === null ? { ...pause, to: time } : pause,
        ),
  };
};

const getRoundKey = (state: KnechtState, actions: KnechtAction[]) =>
  actions.filter(isThrowAction).length - state.round.throwCount;

// Gefangener Ball: der Faenger wirft als naechstes den Trickshot (sein eigener Ball ist davon unabhaengig)
const getCatch = (actions: KnechtAction[], player: number) => {
  const last = actions.filter(isThrowAction).at(-1);
  return last?.type === "trickshot" && last.catcher === player
    ? last.time
    : undefined;
};

// Baelle, die gerade in der Hand sind (je Spieler hoechstens einer)
export const getHeldBalls = (
  clock: TurnClock,
  state: KnechtState,
  actions: KnechtAction[],
): HeldBall[] => {
  if (!clock.balls.length || state.status !== "playing") return [];
  const round = getRoundKey(state, actions);
  const times = new Set(actions.map((action) => action.time));
  return clock.balls.filter(
    (ball) =>
      ball.team === state.activeTeamIndex &&
      ball.round === round &&
      ball.caught === getCatch(actions, ball.player) &&
      (ball.thrown === undefined || !times.has(ball.thrown)) &&
      (ball.follows === undefined || times.has(ball.follows)) &&
      canHoldBall(state, ball.player),
  );
};

// Spieler hat jetzt den Ball. Laeuft seine Uhr schon, bleibt sie unveraendert
export const takeBall = (
  clock: TurnClock,
  state: KnechtState,
  actions: KnechtAction[],
  player: number,
  time: number,
): TurnClock => {
  if (
    !canHoldBall(state, player) ||
    getHeldBalls(clock, state, actions).some((ball) => ball.player === player)
  )
    return clock;
  const caught = getCatch(actions, player);
  const ball: HeldBall = {
    team: state.activeTeamIndex,
    player,
    since: time,
    round: getRoundKey(state, actions),
    after: actions.length,
    ...(caught !== undefined && { caught }),
  };
  return { ...clock, balls: [...clock.balls, ball].slice(-KEEP_BALLS) };
};

// Rueckgaengig: die zuletzt gestartete Uhr, wenn seitdem nichts eingetragen wurde
export const getUndoableBall = (
  clock: TurnClock,
  state: KnechtState,
  actions: KnechtAction[],
) =>
  getHeldBalls(clock, state, actions)
    .filter((ball) => ball.after === actions.length)
    .at(-1) ?? null;

export const dropBall = (clock: TurnClock, ball: HeldBall): TurnClock => ({
  ...clock,
  balls: clock.balls.filter((entry) => entry !== ball),
});

// Allein im Team: der zweite Ball des Zugs liegt schon in der Hand, seine Uhr laeuft nach dem ersten Wurf von selbst weiter.
// Auch ohne Antippen: es gibt nur diesen Werfer. before/actions: Stand vor dem Wurf, next: danach
export const continueAlone = (
  clock: TurnClock,
  before: KnechtState,
  actions: KnechtAction[],
  next: KnechtState,
  action: ThrowAction,
  time: number,
): TurnClock => {
  const { player } = action;
  if (
    action.type !== "throw" ||
    before.config.playerCounts[before.activeTeamIndex] !== 1 ||
    next.activeTeamIndex !== before.activeTeamIndex ||
    before.round.fireRun ||
    next.round.fireRun
  )
    return clock;
  const after = [...actions, action];
  if (getRoundKey(next, after) !== getRoundKey(before, actions)) return clock;
  // Nach Rueckgaengig kann noch der alte zweite Ball da sein
  const recorded = recordThrow(clock, before, actions, action, time);
  const taken = takeBall(
    {
      ...recorded,
      balls: recorded.balls.filter(
        (ball) =>
          ball.thrown !== undefined || ball.team !== next.activeTeamIndex,
      ),
    },
    next,
    after,
    player,
    time,
  );
  return {
    ...taken,
    balls: taken.balls.map((ball) => {
      if (ball.thrown !== undefined || ball.team !== next.activeTeamIndex)
        return ball;
      const { after: _after, ...rest } = ball;
      return { ...rest, follows: action.time };
    }),
  };
};

const isCorrected = (clock: TurnClock, actions: KnechtAction[]) =>
  actions.length < clock.correctedUntil;

export const markCorrected = (clock: TurnClock, until: number): TurnClock =>
  until > clock.correctedUntil ? { ...clock, correctedUntil: until } : clock;

// Wann war dieser Wurf nach der Uhr dieses Handys? Unbekannt (z.B. aelteres Spiel fortgesetzt): Zeit am Wurf, nur geschaetzt
const seenAt = (clock: TurnClock, action: KnechtAction) =>
  clock.throws.find((entry) => entry.time === action.time) ?? {
    time: action.time,
    at: action.clock === "server" ? toDeviceTime(action.time) : action.time,
    exact: false,
  };

const isUsable = (value: number) => value >= 0 && value <= MAX_TIMING_MS;

// Zeiten eines Wurfs, der hier gerade eingetragen wird. state/actions: Stand vor dem Wurf, time: Finger beruehrt das Feld
export const getThrowTiming = (
  clock: TurnClock,
  state: KnechtState,
  actions: KnechtAction[],
  player: number,
  time: number,
): ThrowTiming | undefined => {
  const throws = actions.filter(isThrowAction);
  const inRound = state.round.throwCount;
  const corrected = isCorrected(clock, actions);
  const timing: ThrowTiming = {};

  const ball = getHeldBalls(clock, state, actions).find(
    (held) => held.player === player,
  );
  const held = ball ? getActiveMs(ball.since, time, clock.pauses) : -1;
  if (held >= MIN_HOLD_MS && held <= MAX_TIMING_MS) {
    timing.hold = Math.round(held);
    if (corrected || held > MAX_HOLD_MS) timing.holdEstimated = true;
  } else {
    // Ohne Antippen: ab dem Fang, dem eigenen letzten Wurf in dieser Runde (On Fire, 1 gegen 1) oder dem Ende des Zugs davor
    const reference =
      getCatch(actions, player) !== undefined
        ? throws.at(-1)
        : ((inRound
            ? throws
                .slice(-inRound)
                .filter((action) => action.player === player)
                .at(-1)
            : undefined) ?? throws.at(-1 - inRound));
    const since = reference
      ? getActiveMs(seenAt(clock, reference).at, time, clock.pauses)
      : -1;
    if (isUsable(since))
      Object.assign(timing, { hold: Math.round(since), holdEstimated: true });
  }

  const previous = throws.at(-1);
  if (previous) {
    const seen = seenAt(clock, previous);
    const gap = getActiveMs(seen.at, time, clock.pauses);
    if (isUsable(gap))
      Object.assign(timing, {
        gap: Math.round(gap),
        ...((corrected || !seen.exact) && { gapEstimated: true }),
      });
  }
  return Object.keys(timing).length ? timing : undefined;
};

// Hier eingetragener Wurf: der Ball ist aus der Hand. state/actions: Stand vor dem Wurf, at: Moment nach der Uhr dieses Handys
export const recordThrow = (
  clock: TurnClock,
  state: KnechtState,
  actions: KnechtAction[],
  action: ThrowAction,
  at = action.time,
): TurnClock => {
  const ball = getHeldBalls(clock, state, actions).find(
    (held) => held.player === action.player,
  );
  return {
    ...clock,
    balls: clock.balls.map((entry) =>
      entry === ball ? { ...entry, thrown: action.time } : entry,
    ),
    throws: clock.throws.some((entry) => entry.time === action.time)
      ? clock.throws
      : [
          ...clock.throws,
          { time: action.time, at, exact: !isCorrected(clock, actions) },
        ].slice(-KEEP_THROWS),
  };
};

// Wurf von einem anderen Handy: zaehlt hier ab der Ankunft. Eine hier laufende Uhr dieses Spielers ist damit vorbei
export const recordRemoteThrow = (
  clock: TurnClock,
  team: number,
  action: ThrowAction,
  arrived: number,
): TurnClock => ({
  ...clock,
  balls: clock.balls.map((ball) =>
    ball.team === team &&
    ball.player === action.player &&
    ball.thrown === undefined
      ? { ...ball, thrown: action.time }
      : ball,
  ),
  throws: [
    ...clock.throws,
    { time: action.time, at: arrived, exact: false },
  ].slice(-KEEP_THROWS),
});

// ─── Nachtraeglich bearbeitete Wuerfe ───
// Anderer Werfer: gestoppt wurde ein anderer Spieler, seine Haltezeit ist fuer den neuen nur eine Schaetzung
export const keepTiming = (
  timing: ThrowTiming | undefined,
  samePlayer: boolean,
): { timing?: ThrowTiming } =>
  !timing
    ? {}
    : {
        timing:
          samePlayer || timing.hold === undefined
            ? timing
            : { ...timing, holdEstimated: true },
      };

// Wurf davor geloescht: der Abstand geht jetzt bis zum Wurf davor zurueck (unbekannt = entfaellt)
export const mergeGap = (
  deleted: ThrowTiming | undefined,
  next: ThrowTiming | undefined,
): ThrowTiming | undefined => {
  if (next?.gap === undefined) return next;
  const { gap, gapEstimated, ...rest } = next;
  const total = deleted?.gap === undefined ? -1 : gap + deleted.gap;
  if (!isUsable(total)) return Object.keys(rest).length ? rest : undefined;
  return {
    ...rest,
    gap: total,
    ...((gapEstimated || deleted?.gapEstimated) && { gapEstimated: true }),
  };
};
