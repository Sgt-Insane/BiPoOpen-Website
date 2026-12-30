import { randomBytes } from "node:crypto";
import type { LiveGame, TeamIndex } from "@bipo/shared";
import { ApiError } from "../errors";
import { createWaiting } from "../waiting";

// Bringt fuer das Live-Video Kamera-Handy und Zuschauer zusammen (WebRTC). Das Video selbst laeuft nie ueber den Server.
// Ein Zuschauer schickt sein Angebot (join) und wartet auf die Antwort (getAnswer), die Kamera holt neue Angebote ab (poll).
// Im Arbeitsspeicher: Nach einem Neustart der API muss die Kamera das Live-Video neu starten

// So lange nach der letzten Abfrage der Kamera gilt das Live-Video noch als aktiv. Eine Abfrage wartet selbst bis zu 25 s
const ALIVE_MS = 45_000;
const VIEWER_MS = 5 * 60_000;
const MAX_WAITING = 20;

type Viewer = {
  offer: string;
  joinedAt: number;
  isTaken: boolean;
  answer?: string | null;
}; // null: kein Platz mehr
type Streamer = NonNullable<LiveGame["stream"]>["streamer"];
type Stream = {
  id: string;
  token: string;
  hasAudio: boolean;
  streamer: Streamer;
  leftSide: TeamIndex | null; // Team links im Bild
  viewerCount: number; // meldet die Kamera, nur sie kennt die Verbindungen
  seenAt: number;
  viewers: Map<string, Viewer>;
};

export const createStreams = () => {
  const streams = new Map<string, Stream>();
  const waiting = createWaiting();
  const getAlive = (gameId: string) => {
    const stream = streams.get(gameId);
    return stream && stream.seenAt > Date.now() - ALIVE_MS ? stream : undefined;
  };
  const getOwn = (gameId: string, token: string) => {
    const stream = streams.get(gameId);
    if (!stream || stream.token !== token)
      throw new ApiError(
        404,
        "Das Live-Video läuft nicht mehr oder auf einem anderen Handy",
      );
    return stream;
  };
  const getWatched = (gameId: string) => {
    const stream = getAlive(gameId);
    if (!stream) throw new ApiError(404, "Das Live-Video ist beendet");
    return stream;
  };

  return {
    get: (gameId: string): LiveGame["stream"] => {
      const stream = getAlive(gameId);
      if (!stream) return null;
      const { id, hasAudio, streamer, leftSide, viewerCount } = stream;
      return { id, hasAudio, streamer, leftSide, viewerCount };
    },
    // Loest ein anderes Kamera-Handy ab
    start: (
      gameId: string,
      {
        hasAudio,
        streamer,
        leftSide,
      }: Pick<Stream, "hasAudio" | "streamer" | "leftSide">,
    ) => {
      for (const id of streams.keys()) if (!getAlive(id)) streams.delete(id);
      const old = streams.get(gameId);
      const stream: Stream = {
        id: crypto.randomUUID(),
        token: randomBytes(24).toString("base64url"),
        hasAudio,
        streamer,
        leftSide,
        viewerCount: 0,
        seenAt: Date.now(),
        viewers: new Map(),
      };
      streams.set(gameId, stream);
      if (old) waiting.notify(old.id);
      return { token: stream.token };
    },
    stop: (gameId: string, token: string) => {
      const { id } = getOwn(gameId, token);
      streams.delete(gameId);
      waiting.notify(id);
    },
    setLeftSide: (
      gameId: string,
      token: string,
      leftSide: TeamIndex | null,
    ) => {
      getOwn(gameId, token).leftSide = leftSide;
    },
    setViewerCount: (gameId: string, token: string, viewerCount: number) => {
      getOwn(gameId, token).viewerCount = viewerCount;
    },
    poll: async (gameId: string, token: string) => {
      const { id } = getOwn(gameId, token);
      const viewers = await waiting.waitFor(id, async () => {
        const stream = getOwn(gameId, token);
        stream.seenAt = Date.now();
        const waitingViewers = [...stream.viewers].filter(
          ([, { isTaken }]) => !isTaken,
        );
        for (const [, viewer] of waitingViewers) viewer.isTaken = true;
        return waitingViewers.length
          ? waitingViewers.map(([id, { offer }]) => ({ id, offer }))
          : undefined;
      });
      return { viewers: viewers ?? [] };
    },
    answer: (
      gameId: string,
      token: string,
      viewerId: string,
      answer: string | null,
    ) => {
      const viewer = getOwn(gameId, token).viewers.get(viewerId);
      if (viewer) viewer.answer = answer;
      waiting.notify(viewerId);
    },
    join: (gameId: string, offer: string) => {
      const { id, viewers } = getWatched(gameId);
      for (const [viewerId, { joinedAt }] of viewers)
        if (joinedAt < Date.now() - VIEWER_MS) viewers.delete(viewerId);
      if (
        [...viewers.values()].filter(({ isTaken }) => !isTaken).length >=
        MAX_WAITING
      )
        throw new ApiError(409, "Es schauen schon zu viele zu");
      const viewerId = crypto.randomUUID();
      viewers.set(viewerId, { offer, joinedAt: Date.now(), isTaken: false });
      waiting.notify(id);
      return { viewerId };
    },
    // null: noch keine Antwort, nochmal fragen
    getAnswer: async (gameId: string, viewerId: string) => {
      const answer = await waiting.waitFor(viewerId, async () => {
        const viewer = getWatched(gameId).viewers.get(viewerId);
        if (!viewer) throw new ApiError(404, "Das Live-Video ist beendet");
        if (viewer.answer === null)
          throw new ApiError(409, "Es schauen schon zu viele zu");
        return viewer.answer;
      });
      return { answer };
    },
  };
};
