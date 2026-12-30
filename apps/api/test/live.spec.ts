import {
  KNECHT_RULES,
  type KnechtAction,
  type LiveCreate,
  type LiveState,
} from "@bipo/shared";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startApi, type Api } from "./server";

const STATE: LiveState = {
  startSide: 0,
  startedAt: new Date("2026-12-28T20:00:00Z"),
  cupColors: [],
  actions: [],
  isPaused: false,
  pausedBy: null,
  readyDeviceIds: [],
};
const hit = (cup: number): KnechtAction => ({
  type: "throw",
  player: 0,
  outcome: "hit",
  cup,
  time: 1,
});
const input = (extra: Partial<LiveCreate> = {}): LiveCreate => ({
  sides: [
    { players: [{ name: "Anna Alt" }, { name: "Ben Bunt" }] },
    { players: [{ name: "Cem Blau" }, { name: "Neu Ling" }] },
  ],
  state: STATE,
  device: { name: "Annas Handy", binding: { side: null, position: null } },
  ...extra,
});

let api: Api;
beforeAll(async () => {
  api = await startApi();
  await api.admin.games.post({
    playedAt: new Date(),
    cupColors: [],
    sides: [
      { score: 10, players: [{ name: "Anna Alt", score: 10 }] },
      { score: 5, players: [{ name: "Cem Blau", score: 5 }] },
    ],
  });
});
afterAll(() => api.stop());

const as = (token: string) => ({ headers: { "x-live-token": token } });
const create = async (extra?: Partial<LiveCreate>) => {
  const { data, error } = await api.admin.live.post(input(extra));
  if (!data) throw new Error(JSON.stringify(error));
  return { ...data, route: api.guest.live({ id: data.live.id }) };
};
const second = { name: null, binding: { side: 1 as const, position: null } };

it("zeigt ein Spiel ohne Schreibrecht, Code oder neue Spieler", async () => {
  const before = await api.db.player.count();
  const { live, code, token, route } = await create();
  const { data } = await route.get({ query: {} });
  expect(JSON.stringify(data)).not.toContain(token);
  expect(JSON.stringify(data)).not.toContain(code);
  expect(
    data?.live?.game.sides[0].players.map(({ player }) => player?.name),
  ).toEqual(["Anna Alt", "Ben Bunt"]);
  expect(data?.live?.game.sides[0].players[0]?.player?.slug).toBe("anna-alt");
  expect(await api.db.player.count()).toBe(before);
  expect((await api.guest.live.get()).data?.map(({ id }) => id)).toContain(
    live.id,
  );

  const waiting = await create({ state: { ...STATE, startSide: null } });
  expect((await api.guest.live.get()).data?.map(({ id }) => id)).not.toContain(
    waiting.live.id,
  );
});

it("nimmt neue Wuerfe nur auf dem aktuellen Stand und nur von Geraeten, die dabei sind", async () => {
  const { token, route } = await create();
  const state = { ...STATE, actions: [hit(0)] };
  expect(
    (await route.put({ version: 0, state }, as("falsch"))).error?.status,
  ).toBe(404);
  const { data: first } = await route.put({ version: 0, state }, as(token));
  expect(first).toMatchObject({ isAccepted: true, live: { version: 1 } });
  const { data: late } = await route.put(
    { version: 0, state: { ...STATE, actions: [hit(5)] } },
    as(token),
  );
  expect(late?.isAccepted).toBe(false);
  expect(late?.live.state.actions).toEqual([hit(0)]);
  expect(
    (
      await route.put(
        {
          version: 1,
          state: { ...STATE, actions: [{ type: "quatsch" } as never] },
        },
        as(token),
      )
    ).error?.status,
  ).toBe(422);
});

it("behaelt die Regelversion eines Spiels bis zum Ende", async () => {
  const current = await create({ state: { ...STATE, rules: KNECHT_RULES } });
  const old = await create({ state: { ...STATE, rules: undefined } });
  const sync = ({ route, token }: typeof current, rules?: number) =>
    route.put({ version: 0, state: { ...STATE, rules } }, as(token));
  expect((await sync(current)).data?.live.state.rules).toBe(KNECHT_RULES);
  expect(
    (await sync(old, KNECHT_RULES)).data?.live.state.rules,
  ).toBeUndefined();
});

it("meldet Aenderungen sofort an alle, die warten", async () => {
  const { token, route } = await create();
  const startedAt = Date.now();
  const waiting = [
    route.get({ query: { since: 0 } }),
    route.get({ query: { since: 0 } }),
  ];
  setTimeout(
    () =>
      void route.put(
        { version: 0, state: { ...STATE, actions: [hit(3)] } },
        as(token),
      ),
    300,
  );
  for (const { data } of await Promise.all(waiting))
    expect(data?.live?.version).toBe(1);
  expect(Date.now() - startedAt).toBeLessThan(3000);
});

it("teilt den Tisch auf mehrere Handys auf", async () => {
  const { code, token, route, deviceId } = await create();
  expect(
    (await api.guest.live.peek.post({ code: ` ${code} ` })).data?.devices,
  ).toHaveLength(1);
  expect((await api.guest.live.peek.post({ code: "0000" })).error?.status).toBe(
    404,
  );
  const joins = await Promise.all(
    [1, 2].map(() => api.guest.live.join.post({ code, device: second })),
  );
  expect(joins.map(({ error }) => error?.status ?? 200).sort()).toEqual([
    200, 409,
  ]);
  const joined = joins.find(({ data }) => data)!.data!;
  // Das erste Handy hatte den ganzen Tisch und steht jetzt an der anderen Seite
  expect(joined.live.devices.map(({ side }) => side)).toEqual([0, 1]);
  expect(
    (await route.device.put({ side: 1, position: null }, as(token))).error
      ?.status,
  ).toBe(409);
  expect(
    (await route.device.put({ side: 1, position: 7 }, as(token))).error?.status,
  ).toBe(400);

  await route.devices({ deviceId }).delete(undefined, as(joined.token));
  expect(
    (await route.put({ version: 9, state: STATE }, as(token))).error?.status,
  ).toBe(404);
  const { data } = await route
    .devices({ deviceId: joined.deviceId })
    .delete(undefined, as(joined.token));
  expect(data?.live).toMatchObject({
    status: "live",
    devices: [],
    state: { isPaused: true },
  });
});

it("laesst nur ein Handy eintragen", async () => {
  const { live, code, token, route, deviceId } = await create();
  const { data: joined } = await api.guest.live.join.post({
    code,
    device: second,
  });
  expect(
    (await route.status.put({ status: "saving" }, as(token))).data,
  ).toMatchObject({ isAccepted: true, live: { savingDeviceId: deviceId } });
  expect(
    (await route.status.put({ status: "saving" }, as(joined!.token))).data
      ?.isAccepted,
  ).toBe(false);
  expect(
    (await route.status.put({ status: "live" }, as(joined!.token))).data
      ?.isAccepted,
  ).toBe(false);
  // Abgestuerzt: Nach einer Minute darf das andere
  await api.db.liveGame.update({
    where: { id: live.id },
    data: { updatedAt: new Date(Date.now() - 2 * 60_000) },
  });
  expect(
    (await route.status.put({ status: "saving" }, as(joined!.token))).data
      ?.isAccepted,
  ).toBe(true);
  expect(
    (await route.status.put({ status: "done" }, as(joined!.token))).data?.live
      .status,
  ).toBe("done");
  expect(
    (await route.status.put({ status: "aborted" }, as(token))).data?.isAccepted,
  ).toBe(false);
  expect(
    (
      await api.guest.live.join.post({
        code,
        device: { name: null, binding: { side: 0, position: 0 } },
      })
    ).error?.status,
  ).toBe(404);
});

it("beendet verlassene Spiele", async () => {
  const { live, route } = await create();
  await api.db.liveGame.update({
    where: { id: live.id },
    data: { updatedAt: new Date(Date.now() - 3 * 60 * 60_000) },
  });
  expect((await route.get({ query: {} })).data?.live?.status).toBe("aborted");
  expect((await api.guest.live.get()).data?.map(({ id }) => id)).not.toContain(
    live.id,
  );
});

it("spielt die Revanche mit denselben Handys", async () => {
  const { live, code, token, route, deviceId } = await create({
    state: { ...STATE, cupColors: ["#61C3D9", "#EA5160"], actions: [hit(0)] },
  });
  const { data: joined } = await api.guest.live.join.post({
    code,
    device: second,
  });
  // Erst eintragen
  expect((await route.rematch.post({}, as(token))).error?.status).toBe(409);
  await route.status.put({ status: "saving" }, as(token));
  expect((await route.rematch.post({}, as(joined!.token))).error?.status).toBe(
    409,
  );

  const { data: next } = await route.rematch.post({}, as(token));
  expect(next).toMatchObject({
    token,
    deviceId,
    live: {
      status: "live",
      state: {
        rules: KNECHT_RULES,
        startSide: null,
        actions: [],
        cupColors: ["#61C3D9", "#EA5160"],
      },
      devices: [{}, {}],
    },
  });
  expect(next!.live.id).not.toBe(live.id);
  expect(next!.code).toBe(code);
  expect(
    next!.live.game.sides[1].players.map(({ player }) => player?.name),
  ).toEqual(["Cem Blau", "Neu Ling"]);
  expect((await route.get({ query: {} })).data?.live).toMatchObject({
    status: "done",
    nextId: next!.live.id,
  });

  // Das andere Handy kommt nach und darf weiter eintragen
  const { data: follower } = await route.rematch.post({}, as(joined!.token));
  expect(follower).toMatchObject({
    code: next!.code,
    deviceId: joined!.deviceId,
    live: { id: next!.live.id },
  });
  const { data: synced } = await api.guest
    .live({ id: next!.live.id })
    .put({ version: next!.live.version, state: STATE }, as(joined!.token));
  expect(synced?.isAccepted).toBe(true);
  expect((await route.rematch.post({}, as("fremd"))).error?.status).toBe(404);
});

it("traegt Drittel aus dem Knecht ein, von Hand aber nur halbe Treffer", async () => {
  const sides = [
    {
      score: 10,
      players: [
        { name: "Anna Alt", score: 3.333 },
        { name: "Ben Bunt", score: 3.333 },
        { name: "Dora", score: 3.334 },
      ],
    },
    { score: 4.5, players: [{ name: "Cem Blau", score: 4.5 }] },
  ] as const;
  const game = {
    playedAt: new Date(),
    cupColors: [],
    sides: structuredClone(sides) as never,
  };
  expect((await api.guest.games.post(game)).error?.status).toBe(422);
  const { data } = await api.guest.games.post({
    ...game,
    events: [
      { type: "miss", data: {}, side: 0, position: 2, time: new Date() },
    ],
  });
  expect(data?.sides[0].players.map(({ score }) => score)).toEqual([
    3.333, 3.333, 3.334,
  ]);
});

it("bringt Kamera-Handy und Zuschauer fuer das Live-Video zusammen", async () => {
  const { live, route } = await create();
  expect(
    (await route.stream.viewers.post({ offer: "v=0 a" })).error?.status,
  ).toBe(404);
  expect(
    (await route.stream.post({ hasAudio: true })).data?.token,
  ).toBeTruthy();
  // Ein zweites Handy loest das erste ab
  const { data: first } = await route.stream.post({ hasAudio: true });
  const { data: camera } = await route.stream.post({ hasAudio: false });
  expect(
    (await route.stream.poll.post({}, as(first!.token))).error?.status,
  ).toBe(404);
  const { data: shown } = await route.get({ query: { since: live.version } });
  expect(shown?.live?.stream).toMatchObject({ hasAudio: false });
  expect(JSON.stringify(shown)).not.toContain(camera!.token);

  const polling = route.stream.poll.post({}, as(camera!.token));
  expect(
    (await route.stream.viewers.post({ offer: "quatsch" })).error?.status,
  ).toBe(422);
  const { data: viewer } = await route.stream.viewers.post({
    offer: "v=0 angebot",
  });
  expect((await polling).data?.viewers).toEqual([
    { id: viewer!.viewerId, offer: "v=0 angebot" },
  ]);
  const answering = route.stream.viewers({ viewerId: viewer!.viewerId }).get();
  await route.stream
    .viewers({ viewerId: viewer!.viewerId })
    .put({ answer: "v=0 antwort" }, as(camera!.token));
  expect((await answering).data).toEqual({ answer: "v=0 antwort" });

  const { data: late } = await route.stream.viewers.post({ offer: "v=0 b" });
  await route.stream
    .viewers({ viewerId: late!.viewerId })
    .put({ answer: null }, as(camera!.token));
  expect(
    (await route.stream.viewers({ viewerId: late!.viewerId }).get()).error
      ?.status,
  ).toBe(409);

  // Zahl der Zuschauer: sofort beim Wartenden, ohne neue Version fuer die Handys am Tisch
  const { version } = shown!.live!;
  const waiting = route.get({ query: { since: version, viewerCount: 0 } });
  expect(
    (await route.stream.put({ viewerCount: 9 }, as("falsch"))).error?.status,
  ).toBe(404);
  await route.stream.put({ viewerCount: 2 }, as(camera!.token));
  expect((await waiting).data?.live).toMatchObject({
    version,
    stream: { viewerCount: 2 },
  });

  // Seiten im Bild: Zuschauer erfahren es sofort, aendern kann es nur die Kamera
  expect(shown!.live!.stream!.leftSide).toBeNull();
  const watching = route.get({ query: { since: version, viewerCount: 2 } });
  expect(
    (await route.stream.side.put({ leftSide: 0 }, as("falsch"))).error?.status,
  ).toBe(404);
  await route.stream.side.put({ leftSide: 1 }, as(camera!.token));
  expect((await watching).data?.live?.stream).toMatchObject({ leftSide: 1 });

  expect((await route.stream.delete({}, as("falsch"))).error?.status).toBe(404);
  await route.stream.delete({}, as(camera!.token));
  expect((await route.get({ query: {} })).data?.live?.stream).toBeNull();
});

it("zeigt, wer streamt: Profil vor Konto, sonst niemand", async () => {
  const { live, route } = await create();
  const getStreamer = async () =>
    (await route.get({ query: {} })).data?.live?.stream?.streamer;
  await route.stream.post({ hasAudio: true });
  expect(await getStreamer()).toBeNull();
  await route.stream.post({ hasAudio: true, name: " anna  alt " });
  expect(await getStreamer()).toEqual({ name: "Anna Alt", imageId: null });
  const signedIn = api.admin.live({ id: live.id }).stream;
  await signedIn.post({ hasAudio: true });
  expect(await getStreamer()).toEqual({ name: "Chef", imageId: null });
  await signedIn.post({ hasAudio: true, name: "Neu Ling" });
  expect(await getStreamer()).toEqual({ name: "Neu Ling", imageId: null });
  const { id } = await api.db.player.findFirstOrThrow({
    where: { name: "Anna Alt" },
  });
  await api.db.user.update({ where: { name: "Chef" }, data: { playerId: id } });
  await signedIn.post({ hasAudio: true, leftSide: 1 });
  expect(await getStreamer()).toEqual({ name: "Anna Alt", imageId: null });
  expect((await route.get({ query: {} })).data?.live?.stream?.leftSide).toBe(1);
});
