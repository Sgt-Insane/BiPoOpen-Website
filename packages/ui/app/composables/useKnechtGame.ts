import {
  applyAction,
  canHoldBall,
  canReRack,
  continueReplay,
  createInitialState,
  findFormation,
  findMatchFormation,
  getAllowedThrowers,
  getHittableCups,
  getKnechtConfig,
  getPlayersDone,
  getStandingCups,
  getTeamPoints,
  isTrickshotOpen,
  previewHit,
  replay,
  type BallTouch,
  type BannerEvent,
  type EdgeHit,
  type Formation,
  type KnechtAction,
  type KnechtConfig,
  type KnechtState,
  type ReplayResult,
  type TeamIndex,
  type ThrowTiming,
  type Turn,
} from "@bipo/shared";
import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  shallowRef,
  toRaw,
  watch,
} from "vue";
import { animationLevel, type AnimationLevel } from "../utils/knechtAnimations";
import {
  addContact,
  AFTER_HOLD_GRACE_MS,
  AFTER_HOLD_MS,
  getPathEdge,
  getPathSpot,
  getPathTouches,
  type BallContact,
} from "../utils/knechtBallPath";
import {
  getEnemy,
  getPlayerName,
  type KnechtMatch,
} from "../utils/knechtMatch";
import { useKnechtSound } from "../utils/knechtSound";
import {
  continueAlone,
  createTurnClock,
  dropBall,
  getActiveMs,
  getHeldBalls,
  getThrowTiming,
  getUndoableBall,
  isThrowAction,
  markCorrected,
  recordRemoteThrow,
  recordThrow,
  setClockPaused,
  takeBall as takeBallOnClock,
  type HeldBall,
  type TurnClock,
} from "../utils/knechtTurnClock";
import { nextActionTime, resetActionTimes } from "../utils/serverClock";
import { toStableJson } from "../utils/stableJson";

// Verbindet das Regelwerk (packages/shared/src/knecht/engine.ts) mit der Oberflaeche: Auswahl des Werfers, Bouncer,
// Auswahl der Zusatzbecher, Rueckgaengig, Bearbeiten im Verlauf, Banner und Sound.
// Gespeichert wird hier nichts.

// Zusatzbecher waehlen (zweiter Becher beim Bouncer, Becher 2 und 3 bei der Bombe)
export type CupPick = {
  cup: number;
  bouncer: boolean;
  type: Turn["type"];
  needed: number;
  candidates: number[];
  chosen: number[];
  // Werfer und Zeit des Wurfs (nicht der Becherwahl), dazu was der Ball vorher beruehrt hat (Halten)
  ball: {
    player: number;
    time: number;
    spot?: { x: number; y: number };
    edge?: EdgeHit;
    touches?: BallTouch[];
  };
};

// "Wohin danach?": der Ball war an der Kante oder auf dem Tisch, das Ergebnis steht noch aus.
// Werfer und Zeit gelten ab der ersten Beruehrung, egal wann das Ergebnis eingetragen wird.
export type PendingBall = {
  player: number;
  team: TeamIndex;
  time: number;
  path: BallContact[];
};
// Warum der Countdown gerade steht: Finger liegt auf dem Display, Menue/Pause offen, Handy gesperrt
export type PendingHold = "finger" | "overlay" | "hidden";

// Letzter hier eingetragener Nullwurf: das Feld leuchtet kurz auf
export type MissFlash = {
  id: number;
  rackTeam: number;
  spot: { x: number; y: number };
};

const BANNER_DURATION = 1800;
const CELEBRATION_DURATION = 2200;
// Normaler Treffer: kurze Animation, damit sie beim schnellen Eintragen nicht stoert
const HIT_DURATION = 1400;
// Direkt nach einem Eintrag faengt die Animation Tipps ab: zu schnelles Weitertippen landete im falschen Zug (Nutzertest).
// Danach ist alles darunter bedienbar, auch wenn noch Animationen laufen.
const CELEBRATION_GUARD = 600;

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
// teamIndex: wem die Animation zugewandt ist (bei Formationen das Team, das auf diese Becher wirft)
// note: Zusatz unter dem Namen (z.B. Grund einer Verwarnung)
// racks: stehende Becher beider Tische (Mirror Match, Symmetry Match), Nummern 1-10
export type KnechtCelebration = {
  id: number;
  kind: KnechtCelebrationKind;
  player: string;
  teamIndex: TeamIndex;
  formation?: Formation;
  note?: string;
  racks?: { target: number[]; own: number[] };
};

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

const getCupNumbers = (rack: KnechtState["racks"][number]) =>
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

// Kurze Animationen (laufen oft, sollen beim schnellen Eintragen nicht bremsen)
const QUICK_KINDS: KnechtCelebrationKind[] = [
  "hit",
  "airball",
  "equalizer",
  "miss",
];
// Einstellung im Menue: bei "Besondere" fallen nur die kurzen weg, jede neue Aktion ist also zunaechst besonders
export const isCelebrationShown = (
  kind: KnechtCelebrationKind,
  level: AnimationLevel,
) => level === "all" || (level === "special" && !QUICK_KINDS.includes(kind));

const BALL_DURATION = 900; // so lang wie die Animation kn-ball-fade

// size: Balldurchmesser in Pixeln, passend zur Bechergroesse auf dem Bildschirm
export type BallMark = { id: number; x: number; y: number; size: number };

export const useKnechtGame = (
  match: KnechtMatch,
  initialStartTeamIndex: TeamIndex | null = null,
  initialActions: KnechtAction[] = [],
  initialClock: TurnClock | null = null,
) => {
  const startTeamIndex = ref<TeamIndex | null>(initialStartTeamIndex);
  // Reine Objekte: Die Engine klont mit structuredClone, reaktive scheitern daran
  const actions = shallowRef<KnechtAction[]>(
    toRaw(initialActions).map((action) => toRaw(action)),
  );
  const sound = useKnechtSound();

  const config = computed<KnechtConfig>(() =>
    getKnechtConfig(match.sides, startTeamIndex.value, match.rules),
  );

  // Fortgesetztes Spiel aus einer aelteren Regelversion: nur den noch gueltigen Teil uebernehmen,
  // sonst kaemen neue Wuerfe hinter der ungueltigen Aktion nie im Spielstand an
  const loaded = replay(config.value, actions.value);
  const droppedActions = loaded.error
    ? actions.value.length - loaded.error.index
    : 0;
  if (loaded.error) actions.value = actions.value.slice(0, loaded.error.index);

  // ─── Spielstand ───
  // Zwischenstaende je Anzahl Aktionen: ein neuer Wurf, Rueckgaengig oder das Bearbeiten eines spaeten
  // Wurfs rechnen nur ab dem letzten passenden Stand weiter, statt das ganze Spiel nachzuspielen.
  const snapshots = new Map<number, KnechtState>();
  let snapshotActions: KnechtAction[] = [];
  let snapshotConfig: KnechtConfig | null = null;

  const replayCached = (
    list: KnechtAction[],
    count = list.length,
  ): ReplayResult => {
    if (snapshotConfig !== config.value) {
      snapshotConfig = config.value;
      snapshots.clear();
      snapshotActions = [];
      snapshots.set(0, createInitialState(config.value));
    }
    // Aktionen sind unveraenderlich: gleiches Objekt = gleiche Aktion
    let same = 0;
    while (
      same < list.length &&
      same < snapshotActions.length &&
      list[same] === snapshotActions[same]
    )
      same++;
    snapshots.forEach((_, key) => {
      if (key > same) snapshots.delete(key);
    });
    snapshotActions = list;

    const start = Math.max(
      ...[...snapshots.keys()].filter((key) => key <= count),
    );
    const replayed = continueReplay(
      snapshots.get(start)!,
      list.slice(start, count),
      start,
    );
    snapshots.set(
      replayed.error ? replayed.error.index : count,
      replayed.state,
    );
    return replayed;
  };

  const result = computed(() => replayCached(actions.value));
  const state = computed<KnechtState>(() => result.value.state);
  // Stand nach den ersten count Aktionen (z.B. fuer das Bearbeiten eines Wurfs)
  const getStateAfter = (count: number) =>
    replayCached(actions.value, count).state;
  const isStarted = computed(() => startTeamIndex.value !== null);
  const isOver = computed(() => state.value.status === "over");

  // ─── Werfer ───
  const allowedThrowers = computed(() => getAllowedThrowers(state.value));
  const playersDone = computed(() => getPlayersDone(state.value));
  const chosenPlayer = ref(0);
  // Mehrere Handys: dieses Handy traegt nur fuer bestimmte Spieler ein (z.B. sich selbst und Mitspieler ohne Handy)
  const inputFilter = ref<
    ((team: TeamIndex, player: number) => boolean) | null
  >(null);
  const isEnterable = (player: number) =>
    !inputFilter.value ||
    inputFilter.value(state.value.activeTeamIndex, player);

  // Gewaehlter Spieler, solange er werfen darf, sonst der erste freie (synchron, ohne auf einen Watcher zu warten)
  const selectedPlayer = computed(() => {
    const allowed = allowedThrowers.value;
    // Der Ball liegt noch auf dem Feld: es bleibt sein Werfer
    if (pendingBall.value && allowed.includes(pendingBall.value.player))
      return pendingBall.value.player;
    const enterable = allowed.filter(isEnterable);
    const choices = enterable.length ? enterable : allowed;
    return choices.includes(chosenPlayer.value)
      ? chosenPlayer.value
      : (choices[0] ?? 0);
  });

  // Werfer-Reihenfolge merken: wer im letzten Zug seines Teams den ersten Ball geworfen hat,
  // ist im naechsten Zug des Teams wieder zuerst ausgewaehlt (sonst der erste freie Spieler)
  const firstThrower: (number | null)[] = [null, null];
  watch(
    () => state.value.activeTeamIndex,
    (team) => {
      const remembered = firstThrower[team] ?? null;
      chosenPlayer.value =
        remembered !== null && allowedThrowers.value.includes(remembered)
          ? remembered
          : (allowedThrowers.value[0] ?? 0);
    },
  );

  const selectPlayer = (player: number) => {
    if (!isEnterable(player)) return;
    if (!allowedThrowers.value.includes(player) || pick.value) return;
    // Der naechste Spieler ist dran: der Ball davor ist weg und zaehlt fuer seinen Werfer
    if (pendingBall.value && pendingBall.value.player !== player) {
      const { team } = pendingBall.value;
      settlePending();
      if (state.value.activeTeamIndex !== team) return;
    }
    chosenPlayer.value = player;
  };

  // ─── Zugzeit (siehe knechtTurnClock) ───
  const clock = shallowRef<TurnClock>(
    initialClock ? JSON.parse(JSON.stringify(initialClock)) : createTurnClock(),
  );
  const heldBalls = computed(() =>
    getHeldBalls(clock.value, state.value, actions.value),
  );
  // Wurf, dessen Ergebnis noch offen ist (Zusatzbecher, "Wohin danach?"): die Uhr steht schon
  const openThrow = computed(() => pick.value?.ball ?? pendingBall.value);
  const isBallThrown = (ball: HeldBall) =>
    openThrow.value?.player === ball.player;
  const getHeldMs = (ball: HeldBall, time: number) =>
    getActiveMs(
      ball.since,
      isBallThrown(ball) ? openThrow.value!.time : Math.max(time, ball.since),
      clock.value.pauses,
    );
  const setPaused = (paused: boolean) => {
    clock.value = setClockPaused(clock.value, paused, now());
  };
  // Derselbe Wurf wird gleich noch einmal eingetragen (z.B. Nullwurf wird zum Fang): Zeit und Zugzeit bleiben
  let retake:
    | (Pick<KnechtAction, "time" | "clock"> & {
        timing?: ThrowTiming;
      })
    | null = null;

  const canTakeBall = (player: number) =>
    isStarted.value && canHoldBall(state.value, player) && isEnterable(player);
  // Der Ball auf dem Feld ist der letzte des Zugs: bleibt er weg, ist das andere Team dran
  const pendingEndsTurn = computed(() => {
    const ball = pendingBall.value;
    return (
      !!ball &&
      applyAction(state.value, {
        type: "throw",
        player: ball.player,
        outcome: "miss",
        time: ball.time,
      }).activeTeamIndex !== ball.team
    );
  });

  // Karte angetippt: der Spieler hat den Ball in der Hand und ist, wenn er darf, als Werfer gewaehlt.
  // Laeuft seine Uhr schon, bleibt sie unveraendert. time: Finger beruehrt die Karte
  const takeBall = (player: number, time = now()) => {
    if (!canTakeBall(player)) return;
    const team = state.value.activeTeamIndex;
    // Wer eine Karte antippt, ist beim naechsten Ball: der auf dem Feld ist weg
    settlePending();
    if (state.value.activeTeamIndex !== team) return;
    selectPlayer(player);
    if (
      state.value.activeTeamIndex !== team ||
      !canTakeBall(player) ||
      openThrow.value?.player === player
    )
      return;
    clock.value = takeBallOnClock(
      clock.value,
      state.value,
      actions.value,
      player,
      time,
    );
  };

  const setInputFilter = (
    filter: ((team: TeamIndex, player: number) => boolean) | null,
  ) => {
    inputFilter.value = filter;
    // Diesen Spieler traegt jetzt ein anderes Handy ein
    if (pendingBall.value && !isEnterable(pendingBall.value.player))
      discardPending();
  };

  // ─── Ball noch unterwegs ("Wohin danach?") ───
  // Genau ein Ausgang je Ball: naechster Tipp, Trickshot, Countdown oder verworfen. Jede Aenderung am Spiel, die nicht
  // von diesem Ball kommt (Rueckgaengig, Bearbeiten, Stand eines anderen Handys), verwirft ihn samt Countdown.
  const pendingBall = shallowRef<PendingBall | null>(null);
  const pendingHolds = shallowRef<ReadonlySet<PendingHold>>(new Set());
  // Laufender Countdown (neue Nummer = laeuft von vorne), null = steht
  const pendingCountdown = ref<number | null>(null);
  let pendingTimer: ReturnType<typeof setTimeout> | null = null;
  let countdownId = 0;

  const restartCountdown = () => {
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = null;
    pendingCountdown.value = null;
    if (!pendingBall.value || pendingHolds.value.size) return;
    pendingCountdown.value = ++countdownId;
    pendingTimer = setTimeout(
      () => settlePending(),
      AFTER_HOLD_MS + AFTER_HOLD_GRACE_MS,
    );
  };
  const setPending = (ball: PendingBall | null) => {
    pendingBall.value = ball;
    restartCountdown();
  };
  const discardPending = () => {
    if (pendingBall.value) setPending(null);
  };
  // Countdown anhalten bzw. weiter (dann von vorne)
  const holdPending = (reason: PendingHold, active: boolean) => {
    if (pendingHolds.value.has(reason) === active) return;
    const holds = new Set(pendingHolds.value);
    if (active) holds.add(reason);
    else holds.delete(reason);
    pendingHolds.value = holds;
    restartCountdown();
  };

  // Was der Ball bisher beruehrt hat (spot: erste Stelle auf dem Tisch)
  const takePending = () => {
    const ball = pendingBall.value;
    if (!ball) return null;
    const spot = getPathSpot(ball.path);
    const edge = getPathEdge(ball.path);
    const touches = getPathTouches(ball.path);
    return {
      player: ball.player,
      time: ball.time,
      ...(spot && { spot }),
      ...(edge && { edge }),
      ...(touches && { touches }),
    };
  };

  // Halten losgelassen: der Ball liegt an der Kante oder auf dem Tisch. time: Beginn der Beruehrung
  const placeBall = (contact: BallContact, time = now()): boolean => {
    if (
      needsPlayer.value ||
      pick.value ||
      state.value.status !== "playing" ||
      !isStarted.value
    )
      return false;
    const team = state.value.activeTeamIndex;
    if (
      contact.kind === "rim" &&
      state.value.racks[getEnemy(team)].hit.includes(contact.cup)
    )
      return false;
    const ball = pendingBall.value ?? {
      player: selectedPlayer.value,
      team,
      time,
      path: [],
    };
    setPending({ ...ball, path: addContact(ball.path, contact) });
    return true;
  };

  // Ball ist weg: Nullwurf mit allem, was er beruehrt hat. landing: angetippte Stelle, falls er vorher nicht auf dem Tisch war
  // tapped: gerade auf das Feld getippt. Sonst (Countdown, naechster Spieler) darf die Animation keinen Tipp abfangen
  // offTable: "Vom Tisch", hinten hinausgeflogen
  const settlePending = (
    landing?: { x: number; y: number },
    tapped = false,
    offTable = false,
  ): boolean => {
    const ball = takePending();
    if (!ball) return false;
    const { player, time, spot = landing, edge, touches } = ball;
    setPending(null);
    return dispatch(
      {
        type: "throw",
        player,
        outcome: "miss",
        time,
        ...(spot && { spot }),
        ...(edge && { edge }),
        ...(touches && { touches }),
        ...(offTable && { offTable }),
      },
      false,
      tapped,
    );
  };

  if (getCurrentScope())
    onScopeDispose(() => {
      discardPending();
    });

  // ─── Banner ───
  const banner = ref<BannerEvent>(null);
  let bannerTimer: ReturnType<typeof setTimeout> | null = null;
  const showBanner = (event: BannerEvent) => {
    if (bannerTimer) clearTimeout(bannerTimer);
    banner.value = event;
    if (event)
      bannerTimer = setTimeout(() => {
        banner.value = null;
      }, BANNER_DURATION);
  };

  // ─── Animationen ───
  // Mehrere Animationen nacheinander (z.B. Bombe, danach die neue Formation)
  const celebration = ref<KnechtCelebration | null>(null);
  let celebrationQueue: KnechtCelebration[] = [];
  let celebrationTimer: ReturnType<typeof setTimeout> | null = null;
  let celebrationId = 0;
  const celebrationGuard = ref(false);
  let guardTimer: ReturnType<typeof setTimeout> | null = null;
  const showNextCelebration = () => {
    celebration.value = celebrationQueue.shift() ?? null;
    const duration =
      celebration.value && QUICK_KINDS.includes(celebration.value.kind)
        ? HIT_DURATION
        : CELEBRATION_DURATION;
    celebrationTimer = celebration.value
      ? setTimeout(showNextCelebration, duration)
      : null;
  };
  // Schon gezeigte Aktionen (Stelle im Spiel + Inhalt ohne Zeit). Rueckgaengig und danach derselbe Wurf, ein
  // zurueckgenommener Wurf, der ueber den Abgleich wiederkommt, oder die eigenen Wuerfe nach dem Zusammenfuehren
  // mit einem anderen Handy spielen ihre Animationen und Toene nicht noch einmal ab.
  const celebrated = new Set<string>();
  const actionKey = (action: KnechtAction, index: number) =>
    `${index}:${toStableJson({ ...action, time: undefined, clock: undefined, timing: undefined })}`;
  // true, wenn die Aktion an dieser Stelle zum ersten Mal vorkommt (und merkt sie sich)
  const isFresh = (action: KnechtAction, index: number) => {
    const key = actionKey(action, index);
    if (celebrated.has(key)) return false;
    celebrated.add(key);
    return true;
  };
  actions.value.forEach(isFresh);

  // guard: kurz Tipps abfangen, nur nach einem Tipp auf diesem Handy (nicht beim Wurf eines anderen Handys oder nach dem Countdown)
  const celebrate = (all: Omit<KnechtCelebration, "id">[], guard = true) => {
    const list = all.filter((entry) =>
      isCelebrationShown(entry.kind, animationLevel.value),
    );
    if (!list.length) return;
    // Neue Aktion: Animationen der vorigen Aktion nicht mehr nachholen
    if (celebrationTimer) clearTimeout(celebrationTimer);
    if (guardTimer) clearTimeout(guardTimer);
    celebrationGuard.value = guard;
    if (guard)
      guardTimer = setTimeout(() => {
        celebrationGuard.value = false;
      }, CELEBRATION_GUARD);
    celebrationQueue = list.map((entry) => ({
      ...entry,
      id: now() * 100 + (++celebrationId % 100),
    }));
    showNextCelebration();
  };
  const clearCelebrations = () => {
    if (celebrationTimer) clearTimeout(celebrationTimer);
    celebrationTimer = null;
    celebrationQueue = [];
    celebration.value = null;
  };

  const FANFARE_EVENTS: BannerEvent[] = [
    "on-fire",
    "overtime",
    "win",
    "nachwurf",
  ];

  // Erst das Geraeusch des Wurfs, bei besonderen Momenten danach die Fanfare
  // quiet: ohne Ton (z.B. der Fang folgt auf einen Nullwurf, der schon seinen Ton hatte)
  const playFeedback = (
    next: KnechtState,
    action: KnechtAction,
    quiet = false,
  ) => {
    if (quiet) {
      showBanner(next.banner);
      return;
    }
    if (next.banner === "bomb" || action.type === "deathcup") sound.playBomb();
    else if (action.type === "throw" && action.outcome === "hit")
      sound.playHit();
    else if (action.type === "throw" && action.outcome === "airball")
      sound.playAirball();
    else if (action.type !== "reRack" && action.type !== "turnStart")
      sound.playMiss();
    if (FANFARE_EVENTS.includes(next.banner)) setTimeout(sound.playFire, 350);
    showBanner(next.banner);
  };

  // ─── Aktionen ───
  // entry.time: Uhr dieses Handys (Finger beruehrt das Feld), damit wird die Zugzeit gemessen. Gespeichert wird derselbe
  // Moment als Serverzeit, eindeutig im Spiel (auch gegenueber Wuerfen der anderen Handys)
  const toAction = (entry: KnechtAction): KnechtAction => {
    if (retake && isThrowAction(entry)) return { ...entry, ...retake };
    const timing = isThrowAction(entry)
      ? getThrowTiming(
          clock.value,
          state.value,
          actions.value,
          entry.player,
          entry.time,
        )
      : undefined;
    const stamp = nextActionTime(
      (time) => actions.value.some((action) => action.time === time),
      entry.time,
    );
    return { ...entry, ...stamp, ...(timing && { timing }) } as KnechtAction;
  };

  const dispatch = (entry: KnechtAction, quiet = false, guard = true) => {
    let next: KnechtState;
    const before = state.value;
    const action = toAction(entry);
    const throwingTeam = before.activeTeamIndex;
    // Erster Ball eines normalen Zugs: Werfer fuer den naechsten Zug des Teams merken
    if (
      (action.type === "throw" || action.type === "trickshot") &&
      before.round.ballsDone === 0 &&
      !before.round.current &&
      !before.round.ballsBack &&
      !before.round.fireRun &&
      before.nachwurfTeamIndex === null
    )
      firstThrower[throwingTeam] = action.player;
    try {
      next = applyAction(state.value, action);
    } catch {
      return false;
    }
    if (isThrowAction(action)) {
      const continued = continueAlone(
        clock.value,
        before,
        actions.value,
        next,
        action,
        entry.time,
      );
      clock.value =
        continued !== clock.value
          ? continued
          : recordThrow(clock.value, before, actions.value, action, entry.time);
    }
    // Der offene Ball ist mit diesem Eintrag erledigt
    setPending(null);
    if (action.type === "throw" && action.outcome === "miss")
      flashMiss(before, action);
    const newActions = [...actions.value, action];
    // Den neuen Stand direkt merken, dann muss nichts nachgespielt werden
    snapshotActions = newActions;
    snapshots.set(newActions.length, next);
    actions.value = newActions;
    pick.value = null;
    playFeedback(next, action, quiet);
    // Bombe/Bouncer lief schon vor der Becherwahl: nicht noch einmal zeigen
    const list = celebrationsFor(
      before,
      next,
      action,
      newActions[newActions.length - 2],
    ).filter((entry) => entry.kind !== shownBeforePick);
    shownBeforePick = null;
    // Nach Rueckgaengig derselbe Wurf noch einmal: nur der Ton, keine grossen Animationen
    if (isFresh(action, newActions.length - 1)) celebrate(list, guard);
    return true;
  };

  // Animationen einer Aktion (Wurf, Formation, Folgen), mit Namen und Blickrichtung
  const celebrationsFor = (
    before: KnechtState,
    next: KnechtState,
    action: KnechtAction,
    previous?: KnechtAction,
  ): Omit<KnechtCelebration, "id">[] => {
    const throwingTeam = before.activeTeamIndex;
    // Name unter der Animation: der Werfer, beim Trickshot der Faenger
    const playerIndex =
      action.type === "trickshot"
        ? action.catcher
        : action.type === "throw" ||
            action.type === "deathcup" ||
            action.type === "elbow" ||
            action.type === "ownCup"
          ? action.player
          : null;
    const nameTeam =
      action.type === "elbow" || action.type === "ownCup"
        ? action.team
        : throwingTeam;
    const name =
      playerIndex === null ? "" : getPlayerName(match, nameTeam, playerIndex);
    const { throwKinds, formations, matchFormation, followUps } =
      getCelebrations(before, next, action, previous);
    const facing =
      action.type === "elbow"
        ? getEnemy(action.team)
        : action.type === "ownCup"
          ? action.team
          : throwingTeam;
    const note = action.type === "elbow" ? action.reason : undefined;
    return [
      ...throwKinds.map((kind) => ({
        kind,
        player: name,
        teamIndex: facing,
        ...(note && { note }),
      })),
      ...formations.map(({ rackIndex, formation }) => ({
        kind: "formation" as const,
        player: "",
        teamIndex: getEnemy(rackIndex),
        formation,
      })),
      ...(matchFormation
        ? [
            {
              kind: matchFormation,
              player: "",
              teamIndex: throwingTeam,
              racks: {
                target: getCupNumbers(next.racks[getEnemy(throwingTeam)]),
                own: getCupNumbers(next.racks[throwingTeam]),
              },
            },
          ]
        : []),
      ...followUps.map((kind) => ({ kind, player: name, teamIndex: facing })),
    ];
  };

  // Stand vom anderen Handy uebernehmen. Kamen nur neue Wuerfe dazu, laufen deren Animationen und Toene
  // auch hier (zwei Handys: beide sehen Bombe, On Fire & Co.). Korrekturen im Verlauf bleiben still.
  // quiet: ohne Ton (Zuschauer auf der Live-Seite)
  const syncActions = (
    remote: KnechtAction[],
    quiet = false,
  ): string | null => {
    const current = actions.value;
    const appended =
      remote.length > current.length &&
      current.every(
        (action, index) => toStableJson(action) === toStableJson(remote[index]),
      );
    const ball = pendingBall.value;
    const openPick = pick.value;
    const shown = shownBeforePick;
    const pickTeam = state.value.activeTeamIndex;
    const error = replaceActions(remote);
    if (error) return error;
    // Neue Wuerfe anderer Handys: deren Uhr geht anders, hier zaehlt die Ankunft
    const known = new Set(
      [...current, ...clock.value.throws].map((entry) => entry.time),
    );
    remote.forEach((action, index) => {
      if (isThrowAction(action) && !known.has(action.time))
        clock.value = recordRemoteThrow(
          clock.value,
          getStateAfter(index).activeTeamIndex,
          action,
          now(),
        );
    });
    // Nur der Mitspieler hat an seinem Handy geworfen: der eigene Ball liegt noch da bzw. die Becherwahl geht weiter
    const isMate = (player: number) =>
      appended &&
      remote
        .slice(current.length)
        .every((action) => !("player" in action) || action.player !== player);
    if (ball && isMate(ball.player) && canStillLand(ball)) setPending(ball);
    if (openPick && isMate(openPick.ball.player))
      restorePick(openPick, pickTeam, shown);
    // Das andere Handy hat zurueckgenommen: laufende Animation des zurueckgenommenen Wurfs beenden
    if (remote.length < current.length) {
      banner.value = null;
      clearCelebrations();
    }
    // Alle uebernommenen Aktionen als gesehen merken, gefeiert werden nur neu angehaengte
    const fresh = remote
      .map((action, index) => ({ action, index }))
      .filter(
        ({ action, index }) =>
          isFresh(action, index) && index >= current.length,
      );
    // Nach laengerer Pause (z.B. Handy neu geladen) nicht alle verpassten Wuerfe nachspielen
    if (!appended || remote.length - current.length > 3 || !fresh.length)
      return null;
    const list = fresh.flatMap(({ action, index }) =>
      celebrationsFor(
        getStateAfter(index),
        getStateAfter(index + 1),
        action,
        remote[index - 1],
      ),
    );
    const last = fresh.at(-1)!;
    playFeedback(getStateAfter(last.index + 1), last.action, quiet);
    celebrate(list, false);
    return null;
  };

  const now = () => Date.now();
  // Zeit einer neuen Aktion: Serverzeit, eindeutig im Spiel (auch gegenueber Wuerfen der anderen Handys)
  const stamp = () =>
    nextActionTime((time) =>
      actions.value.some((action) => action.time === time),
    );
  if (!initialActions.length) resetActionTimes();

  const canStillLand = (ball: PendingBall) => {
    const current = state.value;
    return (
      current.status === "playing" &&
      current.activeTeamIndex === ball.team &&
      allowedThrowers.value.includes(ball.player) &&
      isEnterable(ball.player) &&
      ball.path.every(
        (contact) =>
          contact.kind === "table" ||
          !current.racks[getEnemy(ball.team)].hit.includes(contact.cup),
      )
    );
  };

  // Angefangene Becherwahl nach dem Wurf eines Mitspielers fortsetzen, soweit sie noch passt
  const restorePick = (
    open: CupPick,
    team: number,
    shown: KnechtCelebrationKind | null,
  ) => {
    const { player } = open.ball;
    if (
      state.value.activeTeamIndex !== team ||
      !allowedThrowers.value.includes(player) ||
      !hittableCups.value.has(open.cup)
    )
      return;
    const { type, extrasNeeded, extraCandidates } = previewHit(
      state.value,
      open.cup,
      open.bouncer,
      player,
    );
    const chosen = open.chosen.filter((cup) => extraCandidates.includes(cup));
    if (chosen.length >= extrasNeeded) return;
    pick.value = {
      ...open,
      type,
      needed: extrasNeeded,
      candidates: extraCandidates,
      chosen,
    };
    shownBeforePick = shown;
  };

  const missFlash = shallowRef<MissFlash | null>(null);
  const flashMiss = (
    before: KnechtState,
    action: Extract<KnechtAction, { type: "throw" }>,
  ) => {
    // Gehaltene Kanten und Folgen lagen schon sichtbar auf dem Feld
    if (!action.spot || action.touches || action.edge?.contacts) return;
    missFlash.value = {
      id: now() * 100 + (++celebrationId % 100),
      rackTeam: 1 - before.activeTeamIndex,
      spot: action.spot,
    };
  };

  const pick = ref<CupPick | null>(null);
  // Animation, die schon beim Start der Becherwahl lief (Bombe, Bouncer)
  let shownBeforePick: KnechtCelebrationKind | null = null;
  const hittableCups = computed(() => new Set(getHittableCups(state.value)));

  const throwHit = (
    cup: number,
    bouncer: boolean,
    extraCups: number[],
    ball: CupPick["ball"],
  ) => {
    // Reine Kopie: die Auswahl ist reaktiv, die Engine klont den Spielstand
    const { player, time, spot, edge, touches }: CupPick["ball"] = JSON.parse(
      JSON.stringify(ball),
    );
    return dispatch({
      type: "throw",
      player,
      outcome: "hit",
      cup,
      bouncer,
      extraCups,
      time,
      ...(spot && { spot }),
      ...(edge && { edge }),
      ...(touches && { touches }),
    });
  };

  // Becher angetippt: Treffer, oder Zusatzbecher waehrend der Auswahl. true, wenn ein Wurf eingetragen wurde.
  // Liegt der Ball noch auf dem Feld, geht er jetzt rein: ueber die Kante, vom Tisch als Bouncer.
  // time: Finger beruehrt das Feld (gilt als Zeitpunkt des Wurfs, auch wenn danach noch Becher gewaehlt werden)
  const tapCup = (cup: number, time = now()): boolean => {
    const current = pick.value;
    if (current) {
      if (!current.candidates.includes(cup)) return false;
      current.chosen = current.chosen.includes(cup)
        ? current.chosen.filter((other) => other !== cup)
        : [...current.chosen, cup];
      return (
        current.chosen.length === current.needed &&
        throwHit(current.cup, current.bouncer, current.chosen, current.ball)
      );
    }
    if (needsPlayer.value || !hittableCups.value.has(cup)) return false;

    const ball: CupPick["ball"] = takePending() ?? {
      player: selectedPlayer.value,
      time,
    };
    const bouncer = !!ball.spot;
    const preview = previewHit(state.value, cup, bouncer, selectedPlayer.value);
    if (preview.extrasNeeded === 0) return throwHit(cup, bouncer, [], ball);
    const thrower = selectedPlayer.value;
    setPending(null);
    pick.value = {
      cup,
      bouncer,
      type: preview.type,
      needed: preview.extrasNeeded,
      candidates: preview.extraCandidates,
      chosen: [],
      ball,
    };
    // Wie am Tisch: erst die Bombe bzw. der Bouncer, dann die Zusatzbecher waehlen
    shownBeforePick = preview.type === "bomb" ? "bomb" : "bouncer";
    const team = state.value.activeTeamIndex;
    celebrate([
      {
        kind: shownBeforePick,
        player: getPlayerName(match, team, thrower),
        teamIndex: team,
      },
    ]);
    return false;
  };

  const cancelPick = () => {
    // Der Wurf war schon: wird er noch einmal eingetragen, ist sein Zeitpunkt nicht mehr bekannt
    if (pick.value)
      clock.value = markCorrected(clock.value, actions.value.length + 1);
    retake = null;
    pick.value = null;
    shownBeforePick = null;
  };

  // detail: Landestelle und Kante eines Nullwurfs (siehe knechtEdges), Seite eines Airballs.
  // Liegt der Ball noch auf dem Feld, ist er damit weg. Hinten hinaus ist dann kein Airball, sondern "Vom Tisch" (er war schon auf
  // Becher oder Tisch), genauso beim Trickshot.
  const throwMiss = (
    outcome: "miss" | "airball",
    detail: {
      spot?: { x: number; y: number };
      edge?: EdgeHit;
      side?: "links" | "rechts";
    } = {},
    time = now(),
  ) => {
    if (pick.value) return false;
    if (pendingBall.value)
      return settlePending(
        outcome === "miss" ? detail.spot : undefined,
        true,
        outcome === "airball",
      );
    if (needsPlayer.value) return false;
    if (outcome === "airball" && offTableZone.value)
      return dispatch({
        type: "throw",
        player: selectedPlayer.value,
        outcome: "miss",
        time,
        offTable: true,
      });
    const { spot, edge, side } = detail;
    return dispatch({
      type: "throw",
      player: selectedPlayer.value,
      outcome,
      time,
      ...(outcome === "miss"
        ? { ...(spot && { spot }), ...(edge && { edge }) }
        : { ...(side && { side }) }),
    });
  };

  // ─── Ball zurueck? ───
  // Nach jedem Nullwurf (oder solange der Ball noch auf dem Feld liegt) kann ein Spieler des Teams ihn gefangen haben. Das gilt ohne
  // Zeitlimit bis zum naechsten Eintrag, auch wenn schon das andere Team dran ist. Nicht nach Airball und "Vom Tisch".
  const catchOffer = computed<{ team: TeamIndex; player: number } | null>(
    () => {
      if (!isStarted.value || pick.value) return null;
      const ball = pendingBall.value;
      if (ball) return { team: ball.team, player: ball.player };
      const last = actions.value.at(-1);
      if (last?.type !== "throw" || last.outcome !== "miss" || last.offTable)
        return null;
      return { team: state.value.turns.at(-1)!.teamIndex, player: last.player };
    },
  );

  // catcher hat gefangen und wirft den Trickshot. Ein schon eingetragener Nullwurf wird zum Fang (gleiche Zeit, Landestelle, Kante
  // und Zugzeit); war es der letzte Ball des Zugs, ist damit wieder sein Team dran.
  const catchBall = (catcher: number): boolean => {
    const offer = catchOffer.value;
    if (!offer || !(catcher in match.sides[offer.team].players)) return false;
    const ball = takePending();
    if (ball) return dispatch({ type: "trickshot", ...ball, catcher });
    const miss = actions.value.at(-1);
    if (miss?.type !== "throw") return false;
    const { player, time, spot, edge, touches } = miss;
    undo(true);
    // Ohne Ton: der Nullwurf hatte schon seinen
    return dispatch(
      {
        type: "trickshot",
        player,
        catcher,
        time,
        ...(spot && { spot }),
        ...(edge && { edge }),
        ...(touches && { touches }),
      },
      true,
    );
  };
  // Gefangen, aber noch nicht geworfen
  const trickshotPending = computed(() => isTrickshotOpen(state.value));

  // ─── Pro-Modus: ein Ball laesst sich erst eintragen, wenn sein Werfer angetippt ist ───
  // Der Trickshot gehoert dem, der den Ball zurueck hat: der ist schon angetippt.
  const playerRequired = ref(false);
  const setPlayerRequired = (value: boolean) => {
    playerRequired.value = value;
  };
  // Trotzdem auf das Feld getippt: zaehlt hoch, Feld und Spielerkarten weisen darauf hin
  const playerAsked = ref(0);
  const askForPlayer = () => {
    playerAsked.value++;
  };
  const needsPlayer = computed(
    () =>
      playerRequired.value &&
      state.value.status === "playing" &&
      !pick.value &&
      !pendingBall.value &&
      !trickshotPending.value &&
      canTakeBall(selectedPlayer.value) &&
      !heldBalls.value.some((ball) => ball.player === selectedPlayer.value),
  );

  // Die Zone hinter den Bechern heisst "Vom Tisch" statt "Airball": im Zeitfenster nach dem Halten und fuer den ganzen Trickshot
  const offTableZone = computed(
    () => !!pendingBall.value || trickshotPending.value,
  );
  // Beides nur vor dem ersten Wurf: nicht, solange ein Ball unterwegs ist
  const reRack = () =>
    !pendingBall.value && dispatch({ type: "reRack", time: now() });
  const deathcup = (time = now()) =>
    dispatch({ type: "deathcup", player: selectedPlayer.value, time });
  // Eigene Becher und Karten haben nichts mit dem Ball zu tun: ein offener Ball ist vorher weg
  const ownCup = (team: TeamIndex, player: number, cups: number[]) => {
    settlePending();
    return dispatch({ type: "ownCup", team, player, cups, time: now() });
  };
  // Verwarnung (gelb, ohne Becher) oder Strafbier (rot, ein eigener Becher), mit Grund
  const elbow = (
    team: TeamIndex,
    player: number,
    cups: number[],
    card?: "yellow" | "red",
    reason?: string,
  ) => {
    settlePending();
    return dispatch({
      type: "elbow",
      team,
      player,
      cups,
      ...stamp(),
      ...(card && { card }),
      ...(reason && { reason }),
    });
  };

  const undoableBall = computed(() =>
    getUndoableBall(clock.value, state.value, actions.value),
  );
  const canUndo = computed(
    () =>
      !!pick.value ||
      !!pendingBall.value ||
      !!undoableBall.value ||
      actions.value.length > 0,
  );

  // ─── Ball-Anzeige ───
  // Bildschirmkoordinaten: der Ball bleibt dort, wo getippt wurde, auch wenn sich das Feld danach dreht
  const ballMark = ref<BallMark | null>(null);
  let ballTimer: ReturnType<typeof setTimeout> | null = null;
  const markBall = (x: number, y: number, size = 18) => {
    if (ballTimer) clearTimeout(ballTimer);
    ballMark.value = { id: now(), x, y, size };
    ballTimer = setTimeout(() => {
      ballMark.value = null;
    }, BALL_DURATION);
  };

  // Die Uhr eines zurueckgenommenen Wurfs laeuft wieder. Wird er neu eingetragen, sind seine Zeiten nur geschaetzt.
  // keepThrow: derselbe Wurf folgt sofort mit anderem Ergebnis, er behaelt Zeit und Zugzeit
  const undo = (keepThrow = false) => {
    if (pick.value) return cancelPick();
    // Nur den Ball vom Feld nehmen, der letzte Eintrag bleibt
    if (pendingBall.value) {
      clock.value = markCorrected(clock.value, actions.value.length + 1);
      return discardPending();
    }
    // Zugzeit gerade erst gestartet: nur die Uhr zuruecknehmen
    if (undoableBall.value && !keepThrow) {
      clock.value = dropBall(clock.value, undoableBall.value);
      return;
    }
    const last = actions.value.at(-1);
    if (!last) return;
    // Fang zuruecknehmen (z.B. falsches Gesicht angetippt): der Nullwurf davor bleibt, mit allem, was der Ball beruehrt hat
    if (last.type === "trickshot" && !keepThrow) {
      const { catcher: _catcher, ...miss } = last;
      actions.value = [
        ...actions.value.slice(0, -1),
        { ...miss, type: "throw", outcome: "miss" },
      ];
      banner.value = null;
      clearCelebrations();
      return;
    }
    if (isThrowAction(last) && !keepThrow)
      clock.value = markCorrected(clock.value, actions.value.length);
    actions.value = actions.value.slice(0, -1);
    if (isThrowAction(last) && keepThrow)
      retake = {
        time: last.time,
        ...(last.clock && { clock: last.clock }),
        ...(last.timing && { timing: last.timing }),
      };
    banner.value = null;
    clearCelebrations();
  };

  // Verlauf bearbeiten: neue Aktionsliste nur uebernehmen, wenn sie komplett gueltig ist
  const replaceActions = (newActions: KnechtAction[]): string | null => {
    const check = replay(config.value, newActions);
    if (check.error)
      return `Wurf ${check.error.index + 1}: ${check.error.message}`;
    actions.value = newActions;
    pick.value = null;
    shownBeforePick = null;
    return null;
  };

  const start = (teamIndex: TeamIndex) => {
    resetActionTimes();
    startTeamIndex.value = teamIndex;
    actions.value = [];
    clock.value = createTurnClock();
    celebrated.clear();
  };

  // Sicherung: aendert sich das Spiel auf einem anderen Weg, gehoert der offene Ball nicht mehr dazu
  watch(
    actions,
    () => {
      retake = null;
      discardPending();
    },
    { flush: "sync" },
  );

  return {
    match,
    config,
    startTeamIndex,
    actions,
    state,
    getStateAfter,
    droppedActions,
    isStarted,
    isOver,
    allowedThrowers,
    playersDone,
    selectedPlayer,
    selectPlayer,
    clock,
    heldBalls,
    canTakeBall,
    takeBall,
    isBallThrown,
    getHeldMs,
    setPaused,
    setInputFilter,
    setPlayerRequired,
    needsPlayer,
    playerAsked,
    askForPlayer,
    banner,
    celebration,
    celebrationGuard,
    pendingBall,
    pendingHolds,
    pendingCountdown,
    pendingEndsTurn,
    placeBall,
    settlePending,
    discardPending,
    holdPending,
    missFlash,
    pick,
    hittableCups,
    tapCup,
    cancelPick,
    throwMiss,
    catchOffer,
    catchBall,
    trickshotPending,
    offTableZone,
    reRack,
    canReRack: computed(() => canReRack(state.value)),
    deathcup,
    ownCup,
    elbow,
    canUndo,
    undoableBall,
    undo,
    ballMark,
    markBall,
    replaceActions,
    syncActions,
    start,
    sound,
  };
};

export type KnechtGame = ReturnType<typeof useKnechtGame>;
