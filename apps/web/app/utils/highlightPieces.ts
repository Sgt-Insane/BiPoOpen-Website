import {
  getHighlightMoments,
  getKnechtConfig,
  type KnechtAction,
  type LiveGame,
} from "@bipo/shared";

// Welche Stuecke des Kamera-Handys zu wichtigen Szenen gehoeren. Ohne Vue und DOM. Alle Zeiten sind Serverzeit

type Range = { from: number; to: number };
type WatchedGame = {
  actions: KnechtAction[];
  missing: number; // zurueckgenommen und noch nicht neu eingetragen
  seenTimes: Set<number>;
  lateTimes: Set<number>;
  scenes: Range[];
  taken: Set<number>;
  status: LiveGame["status"];
};

export const createPiecePicker = () => {
  const games = new Map<string, WatchedGame>();

  const observe = ({ id, game, state, status, nextId }: LiveGame) => {
    const known = games.get(id);
    const watched: WatchedGame = known ?? {
      actions: [],
      missing: 0,
      seenTimes: new Set(),
      lateTimes: new Set(),
      scenes: [],
      taken: new Set(),
      status,
    };
    games.set(id, watched);
    // Mit der Revanche ist das alte Spiel eingetragen
    watched.status = nextId ? "done" : status;

    const { actions } = state;
    if (known) {
      let same = 0;
      while (
        same < actions.length &&
        actions[same]!.time === watched.actions[same]?.time
      )
        same++;
      watched.missing += watched.actions.length - same;
      // Nach dem Zuruecknehmen neu eingetragen: Die Zeit passt nicht mehr zum Wurf, ausser der Knecht hat sie behalten
      for (const { time } of actions.slice(same)) {
        if (!watched.missing) break;
        watched.missing--;
        if (!watched.seenTimes.has(time)) watched.lateTimes.add(time);
      }
    }
    actions.forEach(({ time }) => watched.seenTimes.add(time));
    watched.actions = actions;
    watched.scenes = getHighlightMoments(
      getKnechtConfig(game.sides, state.startSide, state.rules),
      actions,
    ).filter(({ time }) => !watched.lateTimes.has(time));
  };

  return {
    observe,
    // Spiele, die dieses Stueck brauchen und noch nicht haben
    take: ({ from, to }: Range) =>
      [...games].flatMap(([id, { scenes, taken, status }]) => {
        if (
          status === "aborted" ||
          taken.has(from) ||
          !scenes.some((scene) => scene.from < to && scene.to > from)
        )
          return [];
        taken.add(from);
        return [id];
      }),
    // Eingetragene Spiele mit Stuecken, zu denen nichts mehr kommen kann. until: bis hierhin ist aufgenommen
    takeFinished: (until: number) => {
      const finished = [...games].filter(
        ([, { status, scenes }]) =>
          status === "done" && scenes.every(({ to }) => to <= until),
      );
      finished.forEach(([id]) => games.delete(id));
      return finished.flatMap(([id, { taken }]) => (taken.size ? [id] : []));
    },
    hasOpenGame: () =>
      [...games.values()].some(
        ({ status, taken }) => status === "done" && taken.size > 0,
      ),
  };
};
