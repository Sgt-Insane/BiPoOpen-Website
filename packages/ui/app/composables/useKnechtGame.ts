import {
  applyAction,
  canReRack,
  continueReplay,
  createInitialState,
  findFormation,
  getAllowedThrowers,
  getHittableCups,
  getPlayersDone,
  getStandingCups,
  getTeamPoints,
  previewHit,
  replay,
  type BannerEvent,
  type EdgeHit,
  type Formation,
  type KnechtAction,
  type KnechtConfig,
  type KnechtState,
  type ReplayResult,
  type TeamIndex,
  type Turn,
} from "@bipo/shared";
import { computed, ref, shallowRef, toRaw, watch } from "vue";
import { animationLevel } from "../utils/knechtAnimations";
import {
  getEnemy,
  getPlayerName,
  type KnechtMatch,
} from "../utils/knechtMatch";
import { useKnechtSound } from "../utils/knechtSound";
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
  edge?: EdgeHit; // Knecht Pro (Ballweg): der Ball war vorher an der Kante
};

const BANNER_DURATION = 1800;
const CELEBRATION_DURATION = 2200;
// Normaler Treffer: kurze Animation, damit sie beim schnellen Eintragen nicht stoert
const HIT_DURATION = 1400;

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
  | "owncup";
// teamIndex: wem die Animation zugewandt ist (bei Formationen das Team, das auf diese Becher wirft)
// note: Zusatz unter dem Namen (z.B. Grund einer Verwarnung)
export type KnechtCelebration = {
  id: number;
  kind: KnechtCelebrationKind;
  player: string;
  teamIndex: TeamIndex;
  formation?: Formation;
  note?: string;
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
// 3. was daraus fuer den naechsten Ball/Zug folgt (Heaten Up, On Fire, Balls Back, Nachwurf, Verlaengerung)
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
  return { throwKinds, formations, followUps };
};

// Kurze Animationen (laufen oft, sollen beim schnellen Eintragen nicht bremsen)
const QUICK_KINDS: KnechtCelebrationKind[] = [
  "hit",
  "airball",
  "equalizer",
  "miss",
];
// Bei "Besondere" nur diese, bei "Alle" jede Aktion
const SPECIAL_KINDS: KnechtCelebrationKind[] = [
  "bomb",
  "bouncer",
  "trickshot-hit",
  "ballsback",
  "heating-up",
  "on-fire",
  "formation",
];

const BALL_DURATION = 1500;

// size: Balldurchmesser in Pixeln, passend zur Bechergroesse auf dem Bildschirm
export type BallMark = {
  id: number;
  kind: "miss" | "airball" | "hit";
  x: number;
  y: number;
  size: number;
};

export const useKnechtGame = (
  match: KnechtMatch,
  initialStartTeamIndex: TeamIndex | null = null,
  initialActions: KnechtAction[] = [],
) => {
  const startTeamIndex = ref<TeamIndex | null>(initialStartTeamIndex);
  // Reine Objekte: Die Engine klont mit structuredClone, reaktive scheitern daran
  const actions = shallowRef<KnechtAction[]>(
    toRaw(initialActions).map((action) => toRaw(action)),
  );
  const sound = useKnechtSound();

  const config = computed<KnechtConfig>(() => ({
    playerCounts: [
      match.sides[0].players.length,
      match.sides[1].players.length,
    ],
    startTeamIndex: startTeamIndex.value ?? 0,
  }));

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
    if (allowedThrowers.value.includes(player) && !pick.value)
      chosenPlayer.value = player;
  };

  const setInputFilter = (
    filter: ((team: TeamIndex, player: number) => boolean) | null,
  ) => {
    inputFilter.value = filter;
  };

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
    `${index}:${toStableJson({ ...action, time: undefined, clock: undefined })}`;
  // true, wenn die Aktion an dieser Stelle zum ersten Mal vorkommt (und merkt sie sich)
  const isFresh = (action: KnechtAction, index: number) => {
    const key = actionKey(action, index);
    if (celebrated.has(key)) return false;
    celebrated.add(key);
    return true;
  };
  actions.value.forEach(isFresh);

  const celebrate = (all: Omit<KnechtCelebration, "id">[]) => {
    // Einstellung im Menue: alle, nur besondere (ohne normale Treffer und Airballs) oder keine Animationen
    const list =
      animationLevel.value === "off"
        ? []
        : animationLevel.value === "special"
          ? all.filter((entry) => SPECIAL_KINDS.includes(entry.kind))
          : all;
    if (!list.length) return;
    // Neue Aktion: Animationen der vorigen Aktion nicht mehr nachholen
    if (celebrationTimer) clearTimeout(celebrationTimer);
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
  // quiet: ohne Ton (z.B. Knecht Pro: der Fang folgt auf einen Nullwurf, der schon seinen Ton hatte)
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
  const dispatch = (action: KnechtAction, quiet = false) => {
    let next: KnechtState;
    const before = state.value;
    const throwingTeam = before.activeTeamIndex;
    // Erster Ball eines normalen Zugs: Werfer fuer den naechsten Zug des Teams merken
    if (
      (action.type === "throw" || action.type === "trickshot") &&
      before.round.ballsDone === 0 &&
      !before.round.current &&
      !before.round.ballsBack &&
      before.nachwurfTeamIndex === null
    )
      firstThrower[throwingTeam] = action.player;
    try {
      next = applyAction(state.value, action);
    } catch {
      return false;
    }
    const newActions = [...actions.value, action];
    // Den neuen Stand direkt merken, dann muss nichts nachgespielt werden
    snapshotActions = newActions;
    snapshots.set(newActions.length, next);
    actions.value = newActions;
    bouncerArmed.value = false;
    bounceSpot.value = null;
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
    if (isFresh(action, newActions.length - 1)) celebrate(list);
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
    const { throwKinds, formations, followUps } = getCelebrations(
      before,
      next,
      action,
      previous,
    );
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
    const error = replaceActions(remote);
    // Nach laengerer Pause (z.B. Handy neu geladen) nicht alle verpassten Wuerfe nachspielen
    if (error) return error;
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
    celebrate(list);
    return null;
  };

  const now = () => Date.now();
  // Zeit einer neuen Aktion: Serverzeit, eindeutig im Spiel (auch gegenueber Wuerfen der anderen Handys)
  const stamp = () =>
    nextActionTime((time) =>
      actions.value.some((action) => action.time === time),
    );
  if (!initialActions.length) resetActionTimes();

  const bouncerArmed = ref(false);
  // Knecht Pro: Bouncer in zwei Tipps - erst wo der Ball auf dem Tisch aufkam, dann der Becher
  const bounceSpot = ref<{ x: number; y: number } | null>(null);
  // Aufprall auf dem Tisch ist zu hoeren (wie ein Ball auf dem Tisch)
  const setBounceSpot = (spot: { x: number; y: number }) => {
    if (!bouncerArmed.value || pick.value) return;
    bounceSpot.value = spot;
    sound.playMiss();
  };
  const pick = ref<CupPick | null>(null);
  // Animation, die schon beim Start der Becherwahl lief (Bombe, Bouncer)
  let shownBeforePick: KnechtCelebrationKind | null = null;
  const hittableCups = computed(() => new Set(getHittableCups(state.value)));

  const toggleBouncer = () => {
    if (!pick.value) bouncerArmed.value = !bouncerArmed.value;
    bounceSpot.value = null;
  };

  const throwHit = (
    cup: number,
    bouncer: boolean,
    extraCups: number[] = [],
    edge?: EdgeHit,
  ) => {
    const spot = bouncer ? bounceSpot.value : null;
    return dispatch({
      type: "throw",
      player: selectedPlayer.value,
      outcome: "hit",
      cup,
      bouncer,
      extraCups,
      ...stamp(),
      ...(spot && { spot: { ...spot } }),
      ...(edge && { edge: JSON.parse(JSON.stringify(edge)) as EdgeHit }),
    });
  };

  // Becher angetippt: Treffer, oder Zusatzbecher waehrend der Auswahl. true, wenn ein Wurf eingetragen wurde.
  // edge (Knecht Pro, Ballweg): der Ball war vorher an der Kante
  const tapCup = (cup: number, edge?: EdgeHit): boolean => {
    const current = pick.value;
    if (current) {
      if (!current.candidates.includes(cup)) return false;
      current.chosen = current.chosen.includes(cup)
        ? current.chosen.filter((other) => other !== cup)
        : [...current.chosen, cup];
      return (
        current.chosen.length === current.needed &&
        throwHit(current.cup, current.bouncer, current.chosen, current.edge)
      );
    }
    if (!hittableCups.value.has(cup)) return false;

    const preview = previewHit(
      state.value,
      cup,
      bouncerArmed.value,
      selectedPlayer.value,
    );
    if (preview.extrasNeeded === 0)
      return throwHit(cup, bouncerArmed.value, [], edge);
    pick.value = {
      cup,
      bouncer: bouncerArmed.value,
      type: preview.type,
      needed: preview.extrasNeeded,
      candidates: preview.extraCandidates,
      chosen: [],
      ...(edge && { edge }),
    };
    // Wie am Tisch: erst die Bombe bzw. der Bouncer, dann die Zusatzbecher waehlen
    shownBeforePick = preview.type === "bomb" ? "bomb" : "bouncer";
    const team = state.value.activeTeamIndex;
    celebrate([
      {
        kind: shownBeforePick,
        player: getPlayerName(match, team, selectedPlayer.value),
        teamIndex: team,
      },
    ]);
    return false;
  };

  const cancelPick = () => {
    pick.value = null;
    shownBeforePick = null;
  };

  // detail: Landestelle und Kante eines Nullwurfs (siehe knechtEdges)
  const throwMiss = (
    outcome: "miss" | "airball",
    detail: { spot?: { x: number; y: number }; edge?: EdgeHit } = {},
  ) => {
    if (pick.value) return false;
    return dispatch({
      type: "throw",
      player: selectedPlayer.value,
      outcome,
      ...stamp(),
      ...(outcome === "miss" ? detail : {}),
    });
  };

  const trickshot = (catcher: number, quiet = false) =>
    dispatch(
      { type: "trickshot", player: selectedPlayer.value, catcher, ...stamp() },
      quiet,
    );
  // Gefangen, aber noch nicht geworfen: der Trickshot-Knopf bleibt aktiv und nimmt ihn beim erneuten Tippen zurueck
  const trickshotPending = computed(
    () => actions.value.at(-1)?.type === "trickshot",
  );
  const reRack = () => dispatch({ type: "reRack", ...stamp() });
  const startTurn = () => dispatch({ type: "turnStart", ...stamp() });
  // Knecht Pro: neuer Zug (Runde) hat begonnen, aber noch kein "Zug starten" gedrueckt
  const waitingForTurnStart = computed(() => {
    const current = state.value;
    if (current.status !== "playing" || !isStarted.value) return false;
    if (current.round.throwCount > 0) return false;
    const last = actions.value[actions.value.length - 1];
    return last?.type !== "turnStart";
  });
  const deathcup = () =>
    dispatch({ type: "deathcup", player: selectedPlayer.value, ...stamp() });
  const ownCup = (team: TeamIndex, player: number, cups: number[]) =>
    dispatch({ type: "ownCup", team, player, cups, ...stamp() });
  // Verwarnung (gelb, ohne Becher) oder Strafbier (rot, ein eigener Becher), mit Grund
  const elbow = (
    team: TeamIndex,
    player: number,
    cups: number[],
    card?: "yellow" | "red",
    reason?: string,
  ) =>
    dispatch({
      type: "elbow",
      team,
      player,
      cups,
      ...stamp(),
      ...(card && { card }),
      ...(reason && { reason }),
    });

  const canUndo = computed(() => !!pick.value || actions.value.length > 0);

  // ─── Ball-Anzeige ───
  // Bildschirmkoordinaten: der Ball bleibt dort, wo getippt wurde, auch wenn sich das Feld danach dreht
  const ballMark = ref<BallMark | null>(null);
  let ballTimer: ReturnType<typeof setTimeout> | null = null;
  const markBall = (
    kind: BallMark["kind"],
    x: number,
    y: number,
    size = 18,
  ) => {
    if (ballTimer) clearTimeout(ballTimer);
    ballMark.value = { id: now(), kind, x, y, size };
    ballTimer = setTimeout(() => {
      ballMark.value = null;
    }, BALL_DURATION);
  };

  const undo = () => {
    if (pick.value) return cancelPick();
    if (!actions.value.length) return;
    actions.value = actions.value.slice(0, -1);
    bouncerArmed.value = false;
    bounceSpot.value = null;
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
    bouncerArmed.value = false;
    return null;
  };

  const start = (teamIndex: TeamIndex) => {
    resetActionTimes();
    startTeamIndex.value = teamIndex;
    actions.value = [];
    celebrated.clear();
  };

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
    setInputFilter,
    banner,
    celebration,
    bouncerArmed,
    bounceSpot,
    setBounceSpot,
    toggleBouncer,
    pick,
    hittableCups,
    tapCup,
    cancelPick,
    throwMiss,
    trickshot,
    trickshotPending,
    reRack,
    startTurn,
    waitingForTurnStart,
    canReRack: computed(() => canReRack(state.value)),
    deathcup,
    ownCup,
    elbow,
    canUndo,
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
