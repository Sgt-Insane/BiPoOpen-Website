import {
  applyAction,
  canReRack,
  createInitialState,
  getAllowedThrowers,
  getHittableCups,
  getKnechtConfig,
  getStandingCups,
  KNECHT_RULES,
  type KnechtAction,
  type LiveGame,
} from "@bipo/shared";
import { defineNuxtPlugin } from "#imports";
import { getCompleteDescription, RTC_CONFIG } from "../app/utils/webRtc";

// Nur auf dem eigenen Rechner (siehe nuxt.config.ts): Auf der Startseite laufen immer zwei erfundene Live-Spiele, eins davon mit
// Live-Video (schwarzes Bild). Alle Seiten sind die echten, nur die Antworten der API zu diesen Spielen kommen von hier.
// Alle paar Sekunden faellt ein Wurf, am Ende beginnt das Spiel von vorn

const THROW_MS = 8000;
const FIRST_ACTIONS = 24; // so viele Wuerfe sind am Anfang schon gefallen
const FIRST_THROW_MS = 25_000;

type Sides = LiveGame["game"]["sides"];
type Player = NonNullable<Sides[number]["players"][number]["player"]>;
// players: Plaetze in der Liste der Spieler, je Team
const MOCKS: Record<
  string,
  { players: number[][]; seed: number; streamer?: number }
> = {
  "5b1f3c52-7d0e-4c55-9a53-0d6f4b7e1a01": {
    players: [
      [0, 1],
      [2, 3],
    ],
    seed: 7,
  },
  "5b1f3c52-7d0e-4c55-9a53-0d6f4b7e1a02": {
    players: [
      [4, 5],
      [6, 7],
    ],
    seed: 21,
    streamer: 8,
  },
};

const FALLBACK_NAMES = [
  "Anna Albrecht",
  "Ben Bergmann",
  "Clara Conrad",
  "David Dietrich",
  "Emil Engel",
  "Frida Fuchs",
  "Gustav Graf",
  "Hanna Hoffmann",
  "Ida Imhof",
];
// Die besten Spieler mit Bild aus der lokalen Datenbank, damit es echt aussieht
let players: Promise<Player[]> | undefined;
const loadPlayers = async (load: typeof fetch, origin: string) => {
  const response = await load(`${origin}/api/players`);
  const all = (await response.json()) as (Player & {
    elo: { rating: number } | null;
  })[];
  const best = all
    .filter(({ imageId, elo }) => imageId && elo)
    .sort((one, other) => other.elo!.rating - one.elo!.rating)
    .map(({ id, name, slug, imageId }) => ({ id, name, slug, imageId }));
  if (best.length < FALLBACK_NAMES.length) throw new Error("Zu wenig Spieler");
  return best;
};
const getPlayers = (load: typeof fetch, origin: string) =>
  (players ??= loadPlayers(load, origin).catch(() =>
    FALLBACK_NAMES.map((name) => ({ id: name, name, slug: "", imageId: null })),
  ));

// Zufall mit festem Startwert: Server und Browser spielen dasselbe Spiel
const createRandom = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const getTime = (index: number) =>
  Math.min(index, FIRST_ACTIONS) * FIRST_THROW_MS +
  Math.max(0, index - FIRST_ACTIONS) * THROW_MS;

const playGame = (sides: LiveGame["game"]["sides"], seed: number) => {
  const random = createRandom(seed);
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]!;
  const actions: KnechtAction[] = [];
  let state = createInitialState(getKnechtConfig(sides, 0, KNECHT_RULES));
  for (;;) {
    const time = getTime(actions.length);
    const standing = getStandingCups(
      state.racks[state.activeTeamIndex ? 0 : 1],
    );
    const cups = getHittableCups(state).filter((cup) => standing.includes(cup));
    const player = pick(getAllowedThrowers(state));
    const chance = random();
    const action: KnechtAction =
      canReRack(state) && chance < 0.5
        ? { type: "reRack", time }
        : cups.length && chance < 0.45
          ? { type: "throw", player, outcome: "hit", cup: pick(cups), time }
          : {
              type: "throw",
              player,
              outcome: chance > 0.85 ? "airball" : "miss",
              time,
            };
    state = applyAction(state, action);
    // Bevor es an den letzten Becher geht, ist Schluss: Das Spiel soll live bleiben
    if (
      state.status === "over" ||
      state.racks.some((rack) => getStandingCups(rack).length < 2)
    )
      return actions;
    actions.push(action);
  }
};

// Der Stand haengt nur an der Uhr: Server, Startseite und Live-Seite zeigen immer dasselbe
const getVersion = () => Math.floor(Date.now() / THROW_MS);
const createLive = (id: string, list: Player[]): LiveGame => {
  const { players, seed, streamer } = MOCKS[id]!;
  const sides = players.map((side) => ({
    team: null,
    score: 0,
    players: side.map((index) => ({ player: list[index]!, score: 0 })),
  })) as unknown as Sides;
  const actions = playGame(sides, seed);
  const version = getVersion();
  const step = version % (actions.length - FIRST_ACTIONS + 1);
  const startedAt = (version - step) * THROW_MS - getTime(FIRST_ACTIONS);
  return {
    id,
    version,
    game: {
      id,
      sides,
      competition: null,
      stage: null,
      matchupId: null,
      playedAt: null,
      endedAt: null,
      location: null,
      referee: null,
      cupColors: [],
      hasEvents: false,
      elo: null,
      deletedAt: null,
    },
    state: {
      rules: KNECHT_RULES,
      startSide: 0,
      startedAt: new Date(startedAt),
      cupColors: [],
      actions: actions
        .slice(0, FIRST_ACTIONS + step)
        .map((action) => ({ ...action, time: startedAt + action.time })),
      isPaused: false,
      pausedBy: null,
      readyDeviceIds: [],
    },
    status: "live",
    devices: [],
    savingDeviceId: null,
    endedBy: null,
    nextId: null,
    stream:
      streamer === undefined
        ? null
        : {
            id,
            hasAudio: true,
            leftSide: 1, // die Kamera steht auf der anderen Seite des Tischs
            viewerCount: 3 + (Math.floor(version / 3) % 3),
            streamer: list[streamer]!,
          },
    updatedAt: new Date(),
  };
};

// ─── Kamera: schwarzes Bild ueber eine echte Verbindung im selben Browser ───

let camera: MediaStream | undefined;
const getCamera = () => {
  if (camera) return camera;
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const context = canvas.getContext("2d")!;
  const draw = () => context.fillRect(0, 0, canvas.width, canvas.height);
  draw();
  // Ohne neue Bilder zeigt der Zuschauer nichts an
  setInterval(draw, 200);
  return (camera = canvas.captureStream(10));
};
const answers = new Map<string, string>();
const joinStream = async (offer: string) => {
  const connection = new RTCPeerConnection(RTC_CONFIG);
  await connection.setRemoteDescription({ type: "offer", sdp: offer });
  connection.addTrack(getCamera().getVideoTracks()[0]!, getCamera());
  await connection.setLocalDescription(await connection.createAnswer());
  const viewerId = crypto.randomUUID();
  answers.set(viewerId, await getCompleteDescription(connection));
  return { viewerId };
};

// ─── Antworten statt der API ───

type MockedFetch = typeof fetch & { original?: typeof fetch };

export default defineNuxtPlugin(() => {
  const current: MockedFetch = globalThis.fetch;
  const original = current.original ?? current;
  const mocked: MockedFetch = async (input, init) => {
    const url = new URL(
      input instanceof Request ? input.url : input,
      import.meta.client ? window.location.origin : "http://localhost",
    );
    const [, api, live, id, , viewers, viewerId] = url.pathname.split("/");
    if (api !== "api" || live !== "live") return original(input, init);
    if (!id && (init?.method ?? "GET") === "GET") {
      const response = await original(input, init);
      if (!response.ok) return response;
      const list = await getPlayers(original, url.origin);
      return Response.json([
        ...((await response.json()) as unknown[]),
        ...Object.keys(MOCKS).map((mock) => createLive(mock, list)),
      ]);
    }
    if (!id || !(id in MOCKS)) return original(input, init);
    if (viewerId)
      return Response.json({ answer: answers.get(viewerId) ?? null });
    if (viewers === "viewers") {
      const { offer } = (await new Request(url, init).json()) as {
        offer: string;
      };
      return Response.json(await joinStream(offer));
    }
    if (url.pathname.endsWith(id)) {
      // Wie die echte API: warten, bis es einen neuen Wurf gibt
      if (url.searchParams.get("since") === String(getVersion()))
        await new Promise((resolve) =>
          setTimeout(resolve, THROW_MS - (Date.now() % THROW_MS)),
        );
      const list = await getPlayers(original, url.origin);
      return Response.json({ live: createLive(id, list) });
    }
    return Response.json(
      { message: "Das geht nur bei echten Live-Spielen" },
      { status: 409 },
    );
  };
  mocked.original = original;
  globalThis.fetch = mocked;
});
