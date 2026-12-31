import type { Prisma } from "@bipo/db";
import {
  createLiveState,
  PUSH_GAME_CATEGORIES,
  type GameCreate,
  type LiveState,
  type PushMessage,
  type PushPreferences,
} from "@bipo/shared";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { announceRelease, announceWrapped } from "../src/push/announcements";
import { createPush, type SendPush } from "../src/push/service";
import { startApi, type Api } from "./server";

const sent: {
  endpoint: string;
  message: PushMessage;
  topic: string | undefined;
}[] = [];
let gone = "";
const send: SendPush = async ({ endpoint }, message, { topic }) => {
  if (endpoint === gone) return false;
  sent.push({ endpoint, message, topic });
  return true;
};
const ALL: PushPreferences = {
  openGames: "all",
  leagueGames: "all",
  tournamentResults: "all",
  liveGames: "all",
  livestreams: "all",
  highlights: "all",
  appUpdates: "all",
};
const device = (name: string) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
  keys: { p256dh: "BPk", auth: "aGk" },
});
const game = (
  names: [string, string],
  scores: [number, number] = [10, 7],
  playedAt = new Date(),
): GameCreate => ({
  playedAt,
  cupColors: [],
  sides: [
    { score: scores[0], players: [{ name: names[0], score: null }] },
    { score: scores[1], players: [{ name: names[1], score: null }] },
  ],
});

let api: Api;
beforeAll(async () => {
  api = await startApi(undefined, send);
});
afterAll(() => api.stop());
beforeEach(async () => {
  sent.length = 0;
  gone = "";
  await api.db.pushSubscription.deleteMany();
});
const waitForPush = (count: number) =>
  vi.waitFor(() => {
    expect(sent).toHaveLength(count);
  });

it("merkt sich Einstellungen und behaelt sie bei erneuter Anmeldung", async () => {
  const { data: created } = await api.guest.push.subscription.put({
    subscription: device("a"),
  });
  expect(created).toEqual({
    preferences: ALL, // ein neues Geraet bekommt alles
    followedPlayers: [],
  });
  await api.admin.games.post(game(["Anna", "Ben"]));
  const anna = await api.db.player.findFirstOrThrow({
    where: { name: "Anna" },
  });
  await api.guest.push.subscription.put({
    subscription: device("a"),
    settings: {
      preferences: { ...ALL, openGames: "followed" },
      followedPlayerIds: [anna.id, crypto.randomUUID()],
    },
  });
  const { data } = await api.guest.push.subscription.put({
    subscription: device("a"),
  });
  expect(data?.preferences.openGames).toBe("followed");
  expect(data?.followedPlayers.map(({ name }) => name)).toEqual(["Anna"]);
});

it("schickt nur an echte Push-Dienste", async () => {
  for (const endpoint of [
    "http://fcm.googleapis.com/x",
    "https://db:5432/",
    "https://googleapis.com.example.com/x",
    "https://fcm.googleapis.com:8443/x",
    "nichts",
  ])
    expect(
      (
        await api.guest.push.subscription.put({
          subscription: { ...device("a"), endpoint },
        })
      ).error?.status,
    ).toBe(422);
});

it("meldet ein neues Spiel allen, die es sehen wollen, nur nicht dem eintragenden Geraet", async () => {
  await api.admin.games.post(game(["Anna", "Ben"]));
  const anna = await api.db.player.findFirstOrThrow({
    where: { name: "Anna" },
  });
  const add = (
    name: string,
    openGames: PushPreferences["openGames"],
    followedPlayerIds: string[] = [],
  ) =>
    api.guest.push.subscription.put({
      subscription: device(name),
      settings: { preferences: { ...ALL, openGames }, followedPlayerIds },
    });
  await Promise.all([
    add("alle", "all"),
    add("aus", "off"),
    add("folgt", "followed", [anna.id]),
    add("folgt-niemand", "followed"),
    add("ich", "all"),
  ]);

  const { data } = await api.admin.games.post(game(["Ben", "Anna"], [7, 10]), {
    headers: { "x-push-endpoint": device("ich").endpoint },
  });
  await waitForPush(2);
  expect(sent.map(({ endpoint }) => endpoint.split("/").at(-1)).sort()).toEqual(
    ["alle", "folgt"],
  );
  expect(sent[0]!.message).toMatchObject({
    title: "🍺 Anna gewinnt 10 : 7",
    body: "gegen Ben · Offenes Spiel",
    url: `/Live/${data!.id}`,
    tag: `game-${data!.id}`,
    image: `/vorschau/spiel/${data!.id}.png`,
  });

  // Dieselbe Anfrage nochmal und laengst vergangene Spiele sind keine Neuigkeit
  sent.length = 0;
  await api.admin.games.post({
    ...game(["Ben", "Anna"], [7, 10]),
    id: data!.id,
  });
  await api.admin.games.post(
    game(["Ben", "Anna"], [10, 7], new Date("2020-01-01T12:00:00Z")),
  );
  await api.admin.games.post(game(["Ben", "Anna"], [9.5, 9.5])); // ohne Geraet, also auch an "ich"
  await waitForPush(3);
  expect(sent[0]!.message.title).toBe("🍺 Ben 9,5 : 9,5 Anna");
});

it("meldet ein Live-Spiel mit dem ersten Wurf und ein Live-Video, je Spiel nur einmal", async () => {
  await api.admin.games.post(game(["Anna", "Ben"]));
  const anna = await api.db.player.findFirstOrThrow({
    where: { name: "Anna" },
  });
  const add = (
    name: string,
    preferences: Partial<PushPreferences>,
    followedPlayerIds: string[] = [],
  ) =>
    api.guest.push.subscription.put({
      subscription: device(name),
      settings: { preferences: { ...ALL, ...preferences }, followedPlayerIds },
    });
  await add("aus", { liveGames: "off", livestreams: "off" });
  await add("folgt", { liveGames: "followed" }, [anna.id]);
  await add("folgt-niemand", { liveGames: "followed", livestreams: "off" });
  await add("ich", {});
  const sender = { "x-push-endpoint": device("ich").endpoint };
  const { data: created } = await api.admin.live.post(
    {
      sides: [{ players: [{ name: "Anna" }] }, { players: [{ name: "Ben" }] }],
      location: {
        name: "Stammhaus",
        address: null,
        lat: 51.83,
        lng: 8.31,
        approx: false,
      },
      state: { ...createLiveState(), startSide: 0 },
      device: { name: null, binding: { side: null, position: null } },
    },
    { headers: sender },
  );
  const { live, token } = created!;
  const route = api.guest.live({ id: live.id });
  const filming = api.admin.live({ id: live.id }).stream;
  const headers = { "x-live-token": token, ...sender };
  const sync = (version: number, count: number) => {
    const state: LiveState = {
      ...createLiveState(),
      startSide: 0,
      actions: Array.from({ length: count }, (_, time) => ({
        type: "throw",
        player: 0,
        outcome: "miss",
        time,
      })),
    };
    return route.put({ version, state }, { headers });
  };
  await sync(0, 0);
  await sync(1, 1);
  await waitForPush(1);
  expect(sent[0]).toMatchObject({
    endpoint: device("folgt").endpoint,
    message: {
      title: "🔴 Anna gegen Ben",
      body: "Spiel läuft · Offenes Spiel\n📍 Stammhaus",
      actions: [{ title: "Live verfolgen", url: `/Live/${live.id}` }],
      url: `/Live/${live.id}`,
      tag: `game-${live.id}`,
    },
  });
  await sync(2, 2);
  await filming.post({ hasAudio: true }, { headers: sender });
  await waitForPush(2);
  expect(sent[1]).toMatchObject({
    endpoint: device("folgt").endpoint,
    message: {
      title: "🎥 Anna gegen Ben",
      body: "Livestream läuft · Offenes Spiel\n📍 Stammhaus",
      tag: `game-${live.id}`,
    },
  });

  // Neu gestartetes Video und Revanche melden sich nicht nochmal
  await filming.post({ hasAudio: true });
  await route.status.put({ status: "saving" }, { headers });
  const { data: next } = await route.rematch.post({}, { headers });
  const rematch = await api.db.liveGame.findUniqueOrThrow({
    where: { id: next!.live.id },
  });
  expect(rematch.livePushedAt).not.toBeNull();
  expect(rematch.streamPushedAt).not.toBeNull();
  expect(sent).toHaveLength(2);
});

it("meldet angemeldeten Spielern ihre eigenen Spiele nicht", async () => {
  await api.admin.games.post(game(["Anna", "Ben"]));
  const findPlayer = (name: string) =>
    api.db.player.findFirstOrThrow({ where: { name } });
  const [anna, ben] = [await findPlayer("Anna"), await findPlayer("Ben")];
  const add = async (name: string, user?: Prisma.UserCreateInput) => {
    await api.guest.push.subscription.put({
      subscription: device(name),
      settings: {
        // Auch wer sich selbst folgt, bekommt die eigenen Spiele nicht
        preferences: { ...ALL, openGames: "followed", leagueGames: "followed" },
        followedPlayerIds: [anna.id, ben.id],
      },
    });
    if (!user) return;
    const { id } = await api.db.user.create({ data: user });
    await api.db.pushSubscription.update({
      where: { endpoint: device(name).endpoint },
      data: { userId: id },
    });
  };
  await add("anna", {
    email: "anna@example.com",
    player: { connect: { id: anna.id } },
  });
  await add("ben-wartet", {
    email: "ben@example.com",
    playerRequest: { create: { name: "Ben", playerId: ben.id } },
  });
  await add("gast");
  const { data: created } = await api.admin.games.post(game(["Anna", "Ben"]));
  const annaGegenBen = created!;
  await waitForPush(1);
  expect(sent[0]!.endpoint).toBe(device("gast").endpoint);

  // Ein Spiel ohne Ben sieht Ben, Anna weiterhin nicht
  sent.length = 0;
  await api.admin.games.post(game(["Anna", "Cem"]));
  await waitForPush(2);
  expect(sent.map(({ endpoint }) => endpoint)).toEqual(
    expect.arrayContaining([
      device("ben-wartet").endpoint,
      device("gast").endpoint,
    ]),
  );

  // Alle Arten von Spielen gehen denselben Weg
  sent.length = 0;
  const push = createPush(api.db, undefined, send);
  for (const category of PUSH_GAME_CATEGORIES)
    await push.notifyGame({
      category,
      game: annaGegenBen,
      startedAt: new Date(),
      message: { title: category, body: "", url: "/" },
    });
  expect(new Set(sent.map(({ endpoint }) => endpoint))).toEqual(
    new Set([device("gast").endpoint]),
  );
  expect(sent).toHaveLength(PUSH_GAME_CATEGORIES.length);
});

const HOUR = 60 * 60 * 1000;
const spot = (name: string, lat: number, approx = false) => ({
  name,
  address: null,
  lat,
  lng: 8.31,
  approx,
});
const HOME = spot("Stammhaus", 51.83);
const BAR = spot("Kneipe", 51.9);
// Ein angemeldetes Geraet je Spieler
const addAccounts = async (names: string[]) => {
  for (const name of names) {
    const player = await api.db.player.findFirstOrThrow({ where: { name } });
    await api.guest.push.subscription.put({ subscription: device(name) });
    await api.db.pushSubscription.update({
      where: { endpoint: device(name).endpoint },
      data: {
        user: {
          create: {
            email: `${crypto.randomUUID()}@example.com`,
            playerRequest: { create: { name, playerId: player.id } },
          },
        },
      },
    });
  }
};
const getNames = () =>
  sent.map(({ endpoint }) => endpoint.split("/").at(-1)).sort();

it("meldet nichts, wer in den letzten vier Stunden am selben Ort gespielt hat", async () => {
  const now = Date.now();
  const post = (
    names: [string, string],
    hoursAgo: number,
    location: typeof HOME | null,
  ) =>
    api.admin.games.post({
      ...game(names, [10, 7], new Date(now - hoursAgo * HOUR)),
      location,
    });
  await post(["Da", "Weitergezogen"], 3, HOME);
  await post(["Weitergezogen", "Woanders"], 1, BAR);
  await post(["Gestern", "Niemand"], 5, HOME);
  await post(["Ortlos", "Niemand"], 1, null);
  await addAccounts(["Da", "Weitergezogen", "Woanders", "Gestern", "Ortlos"]);
  sent.length = 0;

  // GPS schwankt um einige Meter, es ist trotzdem derselbe Ort
  await post(["Xaver", "Yann"], 0, { ...HOME, name: "Garten", lat: 51.8302 });
  await waitForPush(4);
  expect(getNames()).toEqual([
    "Gestern",
    "Ortlos",
    "Weitergezogen",
    "Woanders",
  ]);

  // Ohne Ort oder nur mit Ortsteil weiss niemand, wer dort war
  sent.length = 0;
  await post(["Xaver", "Yann"], 0, null);
  await waitForPush(5);
  sent.length = 0;
  await post(["Xaver", "Yann"], 0, spot("Ortsteil", 51.83, true));
  await waitForPush(5);

  // Nachgetragen: Es zaehlt der Beginn dieses Spiels, nicht der Zeitpunkt des Eintragens
  sent.length = 0;
  await post(["Xaver", "Yann"], 2, HOME);
  await waitForPush(2);
  expect(getNames()).toEqual(["Ortlos", "Woanders"]);
});

it("erkennt auch, wer am Nebentisch gerade spielt", async () => {
  await api.admin.games.post(game(["Nele", "Olaf"]));
  await addAccounts(["Nele"]);
  await api.admin.live.post({
    sides: [{ players: [{ name: "Nele" }] }, { players: [{ name: "Olaf" }] }],
    location: HOME,
    state: { ...createLiveState(), startSide: 0 },
    device: { name: null, binding: { side: null, position: null } },
  });
  await api.guest.push.subscription.put({ subscription: device("gast") });
  sent.length = 0;
  await api.admin.games.post({
    ...game(["Xaver", "Yann"]),
    location: HOME,
  });
  await waitForPush(1);
  expect(getNames()).toEqual(["gast"]);
});

it("meldet den Livestream immer, Spiel laeuft danach nur noch ohne Livestream-Meldung", async () => {
  const add = (name: string, preferences: Partial<PushPreferences> = {}) =>
    api.guest.push.subscription.put({
      subscription: device(name),
      settings: {
        preferences: { ...ALL, ...preferences },
        followedPlayerIds: [],
      },
    });
  await add("alles");
  await add("ohne-stream", { livestreams: "off" });
  const { data: created } = await api.admin.live.post({
    sides: [{ players: [{ name: "Xaver" }] }, { players: [{ name: "Yann" }] }],
    state: { ...createLiveState(), startSide: 0 },
    device: { name: null, binding: { side: null, position: null } },
  });
  const { live, token } = created!;
  await api.admin.live({ id: live.id }).stream.post({ hasAudio: true });
  await waitForPush(1);
  expect(getNames()).toEqual(["alles"]);
  const route = api.guest.live({ id: live.id });
  const { data: current } = await route.get({ query: {} });
  await route.put(
    {
      version: current!.live!.version,
      state: {
        ...createLiveState(),
        startSide: 0,
        actions: [{ type: "throw", player: 0, outcome: "miss", time: 0 }],
      },
    },
    { headers: { "x-live-token": token } },
  );
  await waitForPush(2);
  expect(sent[1]!.endpoint).toBe(device("ohne-stream").endpoint);
  // Das Ergebnis ersetzt auf jedem Geraet, was vorher zu diesem Spiel kam
  await api.admin.games.post({ ...game(["Xaver", "Yann"]), id: live.id });
  await waitForPush(4);
  expect(new Set(sent.map(({ message }) => message.tag)).size).toBe(1);
  expect(new Set(sent.map(({ topic }) => topic))).toEqual(
    new Set([live.id.replaceAll("-", "")]),
  );
});

it("vergisst Geraete, die es nicht mehr gibt", async () => {
  await api.guest.push.subscription.put({ subscription: device("weg") });
  gone = device("weg").endpoint;
  await api.guest.push.test.post({ endpoint: gone });
  expect(await api.db.pushSubscription.count()).toBe(0);
  expect(
    (await api.guest.push.test.post({ endpoint: gone })).error?.status,
  ).toBe(404);
});

it("kuendigt das Wrapped einmal an und nur am Tag des Erscheinens", async () => {
  const push = createPush(api.db, undefined, send);
  await api.guest.push.subscription.put({ subscription: device("a") });
  await api.guest.push.subscription.put({
    subscription: device("b"),
    settings: {
      preferences: { ...ALL, appUpdates: "off" },
      followedPlayerIds: [],
    },
  });
  const day = (date: number, hour: number) =>
    new Date(2026, 11, date, hour).getTime();
  await announceWrapped(push, day(4, 17));
  await announceWrapped(push, day(28, 12));
  expect(sent).toHaveLength(0);
  await announceWrapped(push, day(4, 18));
  await announceWrapped(push, day(4, 19));
  expect(sent.map(({ message }) => message.title)).toEqual([
    "🎁 Dein BiPo Wrapped 2026 ist da",
  ]);
});

it("kuendigt eine neue Version einmal an, mit einem Stichpunkt je Zeile", async () => {
  const push = createPush(api.db, undefined, send);
  await api.guest.push.subscription.put({ subscription: device("a") });
  const release = {
    version: "9.0.0",
    date: "2027-01-01",
    title: "Test",
    notes: ["Eins", "Zwei", "Drei", "Vier", "Fünf"],
  };
  await announceRelease(push, [{ ...release, push: false }]);
  await announceRelease(push, [
    { ...release, version: "8.0.0", push: false },
    { ...release, draft: true },
  ]);
  expect(sent).toHaveLength(0);
  await announceRelease(push, [release]);
  await announceRelease(push, [release]);
  expect(sent.map(({ message }) => message)).toMatchObject([
    {
      title: "🎉 9.0.0 · Test",
      body: "• Eins\n• Zwei\n• Drei\n• Vier",
      url: "/Neuigkeiten",
    },
  ]);
  await announceRelease(push, [
    { ...release, version: "9.0.1", push: ["Kurz"] },
  ]);
  expect(sent.at(-1)!.message.body).toBe("Kurz");
});
