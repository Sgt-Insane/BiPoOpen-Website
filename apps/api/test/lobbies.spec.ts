import { afterAll, beforeAll, expect, it } from "vitest";
import { startApi, type Api } from "./server";

let api: Api;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.stop());

let count = 0;
// Ein Handy mit eigener Kennung
const createPhone = (name: string) => {
  const headers = {
    "x-device-id": `handy-${name}-${String(++count).padStart(16, "0")}`,
  };
  const route = (code: string) => api.guest.lobbies({ code });
  return {
    name,
    headers,
    open: async () =>
      (await api.guest.lobbies.post({ name }, { headers })).data!,
    bump: () => api.guest.lobbies.bump.post({ name }, { headers }),
    join: (code: string, as = name) =>
      route(code).join.post({ name: as }, { headers }),
    read: (code: string, since?: number) =>
      route(code).get({ query: { since }, headers }),
    leave: (code: string) => route(code).leave.post({}, { headers }),
    guest: (code: string, guest: string, side: 0 | 1) =>
      route(code).players.post({ name: guest, side }, { headers }),
    remove: (code: string, playerId: string) =>
      route(code).players({ playerId }).delete(undefined, { headers }),
    swap: (code: string) => route(code).swap.post({}, { headers }),
    kind: (code: string, kind: "open" | "league" | "cup") =>
      route(code).kind.put({ kind }, { headers }),
    ready: (
      code: string,
      isReady = true,
      location?: {
        name: string;
        address: null;
        lat: number;
        lng: number;
        approx: boolean;
      },
    ) => route(code).ready.put({ isReady, location }, { headers }),
  };
};
const getSides = (lobby: { players: { name: string; side: number }[] }) =>
  [0, 1].map((side) =>
    lobby.players
      .filter((player) => player.side === side)
      .map(({ name }) => name),
  );

it("bringt zwei Handys mit einem Stoss in dieselbe Lobby", async () => {
  const [anna, ben, cem] = ["Anna", "Ben", "Cem"].map(createPhone) as [
    ReturnType<typeof createPhone>,
    ReturnType<typeof createPhone>,
    ReturnType<typeof createPhone>,
  ];
  const [first, second] = await Promise.all([anna.bump(), ben.bump()]);
  const lobby = second.data!.lobby!;
  expect(first.data!.lobby!.code).toBe(lobby.code);
  expect(getSides(lobby).flat().sort()).toEqual(["Anna", "Ben"]);
  expect(lobby.players.map(({ side }) => side).sort()).toEqual([0, 1]);
  // Das dritte Handy kommt in die bestehende Lobby
  const [third] = await Promise.all([cem.bump(), anna.bump()]);
  expect(third.data!.lobby).toMatchObject({
    code: lobby.code,
    players: [{}, {}, {}],
  });
  // Allein findet man niemanden
  expect((await cem.bump()).data!.lobby).toBeNull();
}, 10_000);

it("zeigt eine Lobby nur denen, die dabei sind, und nie die Kennungen", async () => {
  const [anna, ben] = [createPhone("Anna"), createPhone("Ben")];
  const { code } = await anna.open();
  expect((await ben.read(code)).error?.status).toBe(404);
  const { data } = await ben.join(code);
  expect(JSON.stringify(data)).not.toContain(anna.headers["x-device-id"]);
  expect(data).toMatchObject({ isHost: false, live: null });
  expect((await createPhone("Anna").join(code)).error?.value).toMatchObject({
    message: "Anna ist schon mit einem anderen Handy dabei",
  });
  expect(
    (await api.guest.lobbies({ code }).get({ query: {} })).error?.status,
  ).toBe(400);
  expect((await ben.join("1")).error?.status).toBe(422);
});

it("stellt die Teams zusammen", async () => {
  const [anna, ben] = [createPhone("Anna"), createPhone("Ben")];
  const { code, version } = await anna.open();
  const waiting = anna.read(code, version);
  await ben.join(code);
  expect(getSides((await waiting).data!.lobby!)).toEqual([["Anna"], ["Ben"]]);
  expect(getSides((await ben.swap(code)).data!)).toEqual([["Ben"], ["Anna"]]);

  const { data: withGuest } = await anna.guest(code, "Dora", 1);
  expect(withGuest!.players.find(({ name }) => name === "Dora")).toMatchObject({
    hasPhone: false,
    side: 1,
  });
  expect((await ben.guest(code, "dora", 0)).error?.status).toBe(409);
  // Zu dritt wechselt nur, wer tippt
  expect(getSides((await anna.swap(code)).data!)).toEqual([
    ["Ben", "Anna"],
    ["Dora"],
  ]);
  // Hat doch ein Handy: uebernimmt den Platz
  const { data: joined } = await createPhone("Dora").join(code);
  expect(joined!.players).toHaveLength(3);
  const doraId = joined!.myId!;
  expect((await ben.remove(code, doraId)).error?.status).toBe(403);
  expect((await anna.remove(code, doraId)).data!.players).toHaveLength(2);

  await anna.leave(code);
  expect((await ben.read(code)).data!.lobby).toMatchObject({
    isHost: true,
    players: [{ name: "Ben" }],
  });
  await ben.leave(code);
  expect(await api.db.lobby.count({ where: { code } })).toBe(0);
});

it("startet das Live-Spiel, sobald alle bereit sind", async () => {
  const [anna, ben, cem] = [
    createPhone("Anna"),
    createPhone("Ben"),
    createPhone("Cem"),
  ];
  const { code } = await anna.open();
  await ben.join(code);
  await cem.join(code);
  await anna.guest(code, "Dora", 1);
  await Promise.all([ben.ready(code), cem.ready(code)]);
  expect(
    (await anna.guest(code, "Emil", 1)).data!.players.some(
      ({ isReady }) => isReady,
    ),
  ).toBe(false);

  await Promise.all([
    ben.ready(code),
    cem.ready(code),
    anna.ready(code, true, {
      name: "Garten",
      address: null,
      lat: 51.8,
      lng: 8.3,
      approx: false,
    }),
  ]);
  const [a, b, c] = await Promise.all(
    [anna, ben, cem].map(
      async (phone) => (await phone.read(code)).data!.lobby!,
    ),
  );
  expect(new Set([a!.live!.id, b!.live!.id, c!.live!.id]).size).toBe(1);
  expect(await api.db.liveGame.count({ where: { id: a!.live!.id } })).toBe(1);
  // Zwei Handys in einem Team: jedes fuer seinen Spieler. Allein: fuer das ganze Team
  expect(
    [a, b, c].map((lobby) => [lobby!.live!.side, lobby!.live!.position]),
  ).toEqual([
    [0, 0],
    [1, null],
    [0, 1],
  ]);

  // Lobby und Spiel haben dieselbe PIN
  expect(a!.live!.code).toBe(code);
  const { data: joined } = await api.guest.live.join.post({
    code,
    device: { name: "Anna", binding: { side: 0, position: 0 } },
  });
  expect(joined!.live).toMatchObject({
    state: { startSide: null, isPaused: false },
    game: { location: { name: "Garten" } },
  });
  expect(
    joined!.live.game.sides.map(({ players }) =>
      players.map(({ player }) => player!.name),
    ),
  ).toEqual([
    ["Anna", "Cem"],
    ["Ben", "Dora", "Emil"],
  ]);
  // Kommt spaeter dazu: nur der Code zum Beitreten
  expect((await createPhone("Fred").join(code)).data).toMatchObject({
    myId: null,
    live: { code: a!.live!.code, side: null },
  });

  await api.db.liveGame.update({
    where: { id: a!.live!.id },
    data: { status: "done" },
  });
  expect((await anna.read(code)).error?.status).toBe(404);
});

it("bietet Liga und Pokal an, wenn die beiden Teams dort noch ein Spiel offen haben", async () => {
  const { data: league } = await api.admin.manage.competitions.post({
    type: "league",
    name: "BiPo League",
    season: "2026-27",
    division: 1,
    settings: {
      finalFourSeeds: 0,
      highlightTopSlots: 0,
      promotionSlots: 0,
      relegationSlots: 0,
    },
  });
  const id = league!.competition.id;
  for (const [name, player] of [
    ["Don Promillo", "Gina"],
    ["Likör", "Hans"],
    ["Dritte", "Ida"],
  ] as const)
    await api.admin.manage
      .competitions({ id })
      .teams.post({ name, players: [player] });
  const { data: detail } = await api.admin
    .competitions({ slug: league!.competition.slug })
    .get();
  const stage = detail!.stages.find(({ type }) => type === "season")!;
  const team = (name: string) =>
    detail!.teams.find((team) => team.name === name)!;

  const { data: cup } = await api.admin.manage.competitions.post({
    type: "cup",
    name: "League Cup",
    season: "2026-27",
    teamIds: detail!.teams.map(({ id }) => id),
  });
  await api.admin.manage.competitions({ id: cup!.competition.id }).rounds.post({
    pairings: [[team("Likör").id, team("Don Promillo").id]],
    byes: [team("Dritte").id],
  });

  const [gina, hans] = [createPhone("gina"), createPhone("Hans")];
  const { code } = await gina.open();
  expect((await hans.join(code)).data!.options).toEqual([
    {
      kind: "open",
      title: "Offenes Spiel",
      detail: "Zählt für die Weltrangliste",
    },
    { kind: "league", title: "Liga-Spiel", detail: "1. Liga · Hinspiel" },
    { kind: "cup", title: "Cup-Spiel", detail: expect.any(String) },
  ]);
  expect((await gina.kind(code, "league")).data!.kind).toBe("league");
  // Mit einem Dritten passt es nicht mehr
  const guest = (await gina.guest(code, "Ida", 0)).data!;
  expect(guest).toMatchObject({ kind: "open", options: [{ kind: "open" }] });
  await gina.remove(code, guest.players.find(({ name }) => name === "Ida")!.id);

  await api.admin.games.post({
    playedAt: new Date(),
    cupColors: [],
    stageId: stage.id,
    sides: [
      {
        teamId: team("Likör").id,
        score: 10,
        players: [{ name: "Hans", score: 10 }],
      },
      {
        teamId: team("Don Promillo").id,
        score: 5,
        players: [{ name: "Gina", score: 5 }],
      },
    ],
  });
  await gina.kind(code, "league");
  expect((await gina.read(code)).data!.lobby!.options[1]!.detail).toBe(
    "1. Liga · Rückspiel",
  );
  await gina.ready(code);
  const { data: started } = await hans.ready(code);
  const { data: live } = await api.guest
    .live({ id: started!.live!.id })
    .get({ query: {} });
  expect(live!.live!.game).toMatchObject({
    stage: { id: stage.id },
    sides: [{ team: { name: "Don Promillo" } }, { team: { name: "Likör" } }],
  });
});

it("kommt vor dem ersten Wurf zurueck in die Lobby", async () => {
  const [anna, ben] = [createPhone("Anna"), createPhone("Ben")];
  const { code } = await anna.open();
  await ben.join(code);
  await anna.ready(code);
  const { live } = (await ben.ready(code)).data!;
  const reopen = (phone: typeof anna) =>
    api.guest.lobbies({ code }).reopen.post({}, { headers: phone.headers });
  const [first, second] = await Promise.all([reopen(anna), reopen(ben)]);
  for (const { data } of [first, second])
    expect(data).toMatchObject({
      code,
      live: null,
      players: [{ isReady: false }, { isReady: false }],
    });
  expect(
    await api.db.liveGame.findUnique({ where: { id: live!.id } }),
  ).toMatchObject({ status: "aborted", endedBy: expect.any(String) });

  // Sobald ein Wurf gefallen ist, geht es nicht mehr
  await anna.ready(code);
  const again = (await ben.ready(code)).data!.live!;
  expect(again.code).toBe(code);
  const { id } = again;
  const { state } = await api.db.liveGame.findUniqueOrThrow({ where: { id } });
  await api.db.liveGame.update({
    where: { id },
    data: {
      state: {
        ...(state as object),
        actions: [{ type: "throw", player: 0, outcome: "miss", time: 1 }],
      },
    },
  });
  expect((await reopen(anna)).error?.status).toBe(409);
  expect((await anna.read(code)).data!.lobby!.live!.id).toBe(id);
});
