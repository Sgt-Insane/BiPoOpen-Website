import {
  createLiveState,
  DEFAULT_PUSH_PREFERENCES,
  type GameCreate,
  type LiveState,
  type PushMessage,
  type PushPreferences,
} from "@bipo/shared";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { announceWrapped } from "../src/push/announcements";
import { createPush, type SendPush } from "../src/push/service";
import { startApi, type Api } from "./server";

const sent: { endpoint: string; message: PushMessage }[] = [];
let gone = "";
const send: SendPush = async ({ endpoint }, message) => {
  if (endpoint === gone) return false;
  sent.push({ endpoint, message });
  return true;
};
const ALL: PushPreferences = {
  openGames: "all",
  leagueGames: "all",
  tournamentResults: "all",
  liveGames: "all",
  livestreams: "all",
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
    preferences: DEFAULT_PUSH_PREFERENCES,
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
  await api.guest.push.subscription.put({ subscription: device("neu") }); // anfangs aus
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
      tag: `live-${live.id}`,
    },
  });
  await sync(2, 2);
  await route.stream.post({ hasAudio: true }, { headers: sender });
  await waitForPush(2);
  expect(sent[1]).toMatchObject({
    endpoint: device("folgt").endpoint,
    message: {
      title: "🎥 Anna gegen Ben",
      body: "Livestream läuft · Offenes Spiel\n📍 Stammhaus",
      tag: `live-${live.id}`,
    },
  });

  // Neu gestartetes Video und Revanche melden sich nicht nochmal
  await route.stream.post({ hasAudio: true });
  await route.status.put({ status: "saving" }, { headers });
  const { data: next } = await route.rematch.post({}, { headers });
  const rematch = await api.db.liveGame.findUniqueOrThrow({
    where: { id: next!.live.id },
  });
  expect(rematch.livePushedAt).not.toBeNull();
  expect(rematch.streamPushedAt).not.toBeNull();
  expect(sent).toHaveLength(2);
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
