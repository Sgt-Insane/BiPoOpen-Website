import {
  DEFAULT_PLACE_RADIUS,
  getDistance,
  type Game,
  type LiveState,
} from "@bipo/shared";
import type { Db } from "@bipo/db";

// Wer schon am Ort ist, braucht keine Nachricht: Das letzte eigene Spiel war kurz vor diesem und am selben Ort.
// Es zaehlt immer der Beginn des Spiels, damit fuer "Spiel läuft", Livestream und Ergebnis dasselbe gilt
const PRESENCE_MS = 4 * 60 * 60 * 1000;

type Place = {
  id: string;
  lat: number;
  lng: number;
  approx: boolean;
} | null;
export type PushedGame = Pick<
  Game,
  "id" | "sides" | "location" | "competition"
>;

export const getPlayerIds = ({ sides }: Pick<Game, "sides">) =>
  sides.flatMap(({ players }) =>
    players.flatMap(({ player }) => player?.id ?? []),
  );

// Ungefaehre Orte sagen nur den Ortsteil, dort waren vielleicht zwei verschiedene Feiern
const isSamePlace = (a: Place, b: Place) =>
  !!a &&
  !!b &&
  !a.approx &&
  !b.approx &&
  (a.id === b.id || getDistance(a, b) <= DEFAULT_PLACE_RADIUS);

export const findPresentPlayerIds = async (
  db: Db,
  game: PushedGame,
  startedAt: Date,
): Promise<string[]> => {
  const since = new Date(startedAt.getTime() - PRESENCE_MS);
  const [competitions, games, liveGames] = await Promise.all([
    // Turnierspiele ohne eigenen Ort finden am Ort des Turniers statt
    db.competition.findMany({
      where: { locationId: { not: null } },
      select: { id: true, location: true },
    }),
    db.game.findMany({
      where: {
        id: { not: game.id },
        deletedAt: null,
        playedAt: { gte: since, lt: startedAt },
      },
      select: {
        playedAt: true,
        location: true,
        stage: { select: { competitionId: true } },
        sides: { select: { players: { select: { playerId: true } } } },
      },
    }),
    // Noch nicht eingetragen: Am Nebentisch laeuft gerade ein Spiel
    db.liveGame.findMany({
      where: {
        id: { not: game.id },
        status: { in: ["live", "saving"] },
        createdAt: { gte: since, lt: startedAt },
      },
      select: { game: true, state: true, createdAt: true },
    }),
  ]);
  const getPlace = (location: Place, competitionId?: string): Place =>
    location ??
    competitions.find(({ id }) => id === competitionId)?.location ??
    null;
  const place = getPlace(game.location, game.competition?.id);
  if (!place || place.approx) return [];

  const lastPlaces = new Map<string, { time: number; place: Place }>();
  const add = (playerId: string | null, time: number, place: Place) => {
    if (playerId && time >= (lastPlaces.get(playerId)?.time ?? 0))
      lastPlaces.set(playerId, { time, place });
  };
  for (const { playedAt, location, stage, sides } of games)
    for (const { players } of sides)
      for (const { playerId } of players)
        add(
          playerId,
          playedAt!.getTime(),
          getPlace(location, stage?.competitionId),
        );
  for (const row of liveGames) {
    const running = row.game as unknown as Game;
    const { startedAt: start } = row.state as unknown as LiveState;
    const time = start ? new Date(start).getTime() : row.createdAt.getTime();
    if (time < startedAt.getTime())
      for (const playerId of getPlayerIds(running))
        add(
          playerId,
          time,
          getPlace(running.location, running.competition?.id),
        );
  }
  return [...lastPlaces]
    .filter(([, last]) => isSamePlace(last.place, place))
    .map(([playerId]) => playerId);
};
