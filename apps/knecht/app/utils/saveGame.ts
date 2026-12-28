import {
  getFinalPlayerPoints,
  getGameEvents,
  getTeamPoints,
  PUSH_ENDPOINT_HEADER,
  replay,
  type GameCreate,
  type KnechtState,
} from "@bipo/shared";

// Version der Spielregeln, mit der aufgezeichnet wurde
const ENGINE_VERSION = 1;

// Das fertige Spiel als Eingabe fuer die API
export const toGameCreate = (
  {
    match,
    startSide,
    actions,
  }: Pick<StoredKnechtGame, "match" | "startSide" | "actions">,
  referee: string | null,
): GameCreate => {
  const { state } = replay(
    {
      playerCounts: [
        match.sides[0].players.length,
        match.sides[1].players.length,
      ],
      startTeamIndex: startSide ?? 0,
    },
    actions,
  );
  const points = getFinalPlayerPoints(state);
  const lastTime = state.turns.at(-1)?.time;
  return {
    id: match.id,
    stageId: match.stageId,
    matchupId: match.matchupId,
    location: match.location,
    cupColors: match.cupColors,
    referee,
    playedAt: new Date(match.startedAt ?? Date.now()),
    endedAt: lastTime ? new Date(lastTime) : null,
    sides: match.sides.map(({ team, players }, side) => ({
      teamId: team?.id,
      // Drittel summieren sich nur gerundet genau
      score:
        Math.round(
          points[side]!.reduce((sum, score) => sum + score, 0) * 1000,
        ) / 1000,
      players: players.map(({ name }, position) => ({
        name,
        score: points[side]![position]!,
      })),
    })) as GameCreate["sides"],
    events: getGameEvents(state),
    recording: { engineVersion: ENGINE_VERSION, actions },
  };
};
// Das Spiel fuer die Anzeigen der Webseite, noch bevor es eingetragen ist
export const toThrowGame = (
  { sides, cupColors, startedAt }: KnechtMatch,
  state: KnechtState,
): StoryGame => {
  const points = getFinalPlayerPoints(state);
  const scores = getTeamPoints(state);
  const lastTime = state.turns.at(-1)?.time;
  return {
    cupColors,
    events: getGameEvents(state),
    playedAt: startedAt ? new Date(startedAt) : null,
    endedAt: lastTime ? new Date(lastTime) : null,
    sides: sides.map(({ team, players }, side) => ({
      team,
      score: scores[side]!,
      // Neue Spieler haben noch keine Kennung
      players: players.map(({ name, imageId }, position) => ({
        player: { id: name, name, slug: "", imageId },
        score: points[side]![position]!,
      })),
    })) as StoryGame["sides"],
  };
};
export const saveKnechtGame = (
  api: ReturnType<typeof useApi>,
  game: StoredKnechtGame,
  referee: string | null,
) =>
  unwrap(
    api.games.post(toGameCreate(game, referee), {
      headers: { [PUSH_ENDPOINT_HEADER]: pushSender.endpoint || undefined },
    }),
  );

// Angemeldet wird auf der Webseite, der Knecht liest nur mit
export const loadPushSender = async () => {
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    pushSender.endpoint =
      (await registration?.pushManager.getSubscription())?.endpoint ?? "";
  } catch {
    /* ohne Benachrichtigungen */
  }
};
