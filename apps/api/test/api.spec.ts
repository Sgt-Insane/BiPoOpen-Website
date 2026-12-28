import type { Game, GameCreate, GameQuery } from "@bipo/shared";
import type { LegacyData, LegacyGame } from "@bipo/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApi, type Api } from "./server";

const leagueGame = (
  id: string,
  team1: string,
  team2: string,
  extra: Partial<LegacyGame>,
): LegacyGame => ({
  _id: id,
  time: 1_700_000_000_000,
  season: "2026-27",
  league: 1,
  team1: { players: [{ name: team1, score: 10 }] },
  team2: { players: [{ name: team2, score: 8 }] },
  ...extra,
});
const data: LegacyData = {
  openGames: [
    {
      _id: "o1",
      time: 1_600_000_000_000,
      team1: { players: [{ name: "Rene Rot", score: 10 }] },
      team2: { players: [{ name: "René Rot", score: 4 }] },
    },
  ],
  leagueGames: [leagueGame("l1", "4Fisch", "Hopfenstreife", {})],
  leagueCups: [
    {
      _id: "c1",
      season: "2026-27",
      name: "BiPo League Cup",
      participants: ["Wonne", "Ostgold", "4Fisch"].map((teamName) => ({
        teamName,
        league: 1,
      })),
      rounds: [
        {
          name: "1. Runde",
          bestOf: 1,
          pairings: [{ team1: "Ostgold", team2: "Wonne" }],
          byes: ["4Fisch"],
        },
      ],
    },
  ],
  tournaments: [
    {
      _id: "t1",
      name: "Weck BiPo Open 2020",
      teams: [
        { _id: "a", name: "A", players: ["Anna Alt", "Ben Bunt"] },
        { _id: "b", name: "B", players: ["Cem Blau", "Rene Rot"] },
      ],
      groupPhase: {
        groups: [{ teams: [{ teamID: "a" }, { teamID: "b" }] }],
        matches: [
          [
            {
              _id: "m1",
              team1ID: "a",
              team2ID: "b",
              result: { team1Score: 10, team2Score: 7 },
            },
            { _id: "m2", team1ID: "a", team2ID: "b" },
          ],
        ],
      },
      koPhase: { matches: [] },
      settings: {
        trackPlayerShots: true,
        fixedGroupAmmount: "1",
        advancingTeamsPerGroup: 2,
      },
    },
  ],
  shots: [],
};

const openGame = (extra: Partial<GameCreate> = {}): GameCreate => ({
  playedAt: new Date("2026-12-01T20:00:00Z"),
  cupColors: [],
  sides: [
    {
      score: 10,
      players: [
        { name: "Anna Alt", score: 5.5 },
        { name: "Neu Ling", score: 4.5 },
      ],
    },
    { score: 7, players: [{ name: " cem  BLAU ", score: 7 }] },
  ],
  ...extra,
});

let api: Api;
let db: Api["db"];
let baseUrl: string;
let guest: Api["guest"];
let admin: Api["admin"];
let logIn: Api["logIn"];

beforeAll(async () => {
  api = await startApi(data);
  ({ db, baseUrl, guest, admin, logIn } = api);
});
afterAll(() => api?.stop());

const create = async (game: GameCreate, api = guest) => {
  const { data: created, error } = await api.games.post(game);
  if (error)
    throw new Error(
      `${error.status}: ${(error.value as { message?: string }).message}`,
    );
  return created;
};

describe("Anmeldung", () => {
  it("unterscheidet Gast und Admin", async () => {
    expect((await guest.auth.me.get()).data).toEqual({
      user: null,
      permissions: [
        "game.create",
        "shot.write",
        "registration.create",
        "player.image",
      ],
    });
    const { data: me } = await admin.auth.me.get();
    expect(me?.user?.name).toBe("Chef");
    expect(me?.permissions).toContain("competition.manage");
  });

  it("setzt ein sicheres Cookie und speichert nur den Hash", async () => {
    const cookie = (
      await logIn("geheim", "1.1.1.1", { "x-forwarded-proto": "https" })
    ).headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Secure/i);
    const token = cookie.split(";")[0]!.split("=")[1]!;
    expect(
      (await db.session.findMany()).map((session) => session.tokenHash),
    ).not.toContain(token);
  });

  it("lehnt falsche Passwoerter ab und bremst nach zehn Versuchen", async () => {
    const statuses = [];
    for (let i = 0; i < 11; i++)
      statuses.push((await logIn("falsch", "2.2.2.2")).status);
    expect(statuses).toEqual([...Array(10).fill(401), 429]);
    expect((await logIn("geheim", "3.3.3.3")).status).toBe(200);
  });

  it("beendet die Sitzung beim Abmelden, nach Ablauf und bei gesperrtem Konto", async () => {
    const getMe = async (cookie: string) =>
      (
        await (
          await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } })
        ).json()
      ).user;
    const start = async () =>
      (await logIn("geheim")).headers.get("set-cookie")!.split(";")[0]!;

    const loggedOut = await start();
    await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { cookie: loggedOut },
    });
    expect(await getMe(loggedOut)).toBeNull();

    const blocked = await start();
    await db.user.updateMany({ data: { isActive: false } });
    expect(await getMe(blocked)).toBeNull();
    await db.user.updateMany({ data: { isActive: true } });
    expect(await getMe(blocked)).not.toBeNull();

    const [newest] = await db.session.findMany({
      orderBy: { createdAt: "desc" },
      take: 1,
    });
    await db.session.update({
      where: { tokenHash: newest!.tokenHash },
      data: { expiresAt: new Date(0) },
    });
    expect(await getMe(blocked)).toBeNull();
  });
});

describe("Lesen", () => {
  it("laesst Turniere auf Wunsch weg", async () => {
    const total = async (query: object) =>
      (await guest.games.get({ query: { limit: 1, ...query } })).data!.total;
    expect(await total({ withoutTournaments: true })).toBe(
      (await total({})) - (await total({ kind: "tournament" })),
    );
  });

  it("filtert nach Art und Spieler", async () => {
    const count = async (query: GameQuery) =>
      (await guest.games.get({ query })).data?.total;
    expect(await count({ kind: "league" })).toBe(1);
    expect(await count({ kind: "tournament" })).toBe(1);
    const { data: players } = await guest.players.get();
    // Rene spielt offen und im Turnier, René nur offen
    expect(
      await count({
        playerId: players!.find((player) => player.name === "Rene Rot")!.id,
      }),
    ).toBe(2);
    expect(
      await count({
        playerId: players!.find((player) => player.name === "René Rot")!.id,
      }),
    ).toBe(1);
  });

  it("sucht nach Spielern und Teams", async () => {
    const find = async (search: string) =>
      (await guest.games.get({ query: { search } })).data!.games;
    expect((await find("anna")).length).toBeGreaterThan(0);
    expect(
      (await find("hopfenstr")).map((game) => game.competition?.type),
    ).toEqual(["league"]);
    expect(await find("%")).toEqual([]);
    expect(await find("gibtesnicht")).toEqual([]);
  });

  it("sortiert Turnierspiele ohne Uhrzeit nach dem Turniertag ein", async () => {
    const { data: list } = await guest.games.get({ query: { limit: 200 } });
    const dates = list!.games
      .map((game) => game.playedAt ?? game.competition!.startsAt!)
      .map(Number);
    expect(dates).toEqual([...dates].sort((a, b) => b - a));
  });

  it("liefert Wettbewerbe mit Teams und Paarungen", async () => {
    const { data: competitions } = await guest.competitions.get();
    expect(competitions!.map((competition) => competition.slug)).toContain(
      "cup-2026-27",
    );
    const { data: cup } = await guest
      .competitions({ slug: "cup-2026-27" })
      .get();
    expect(cup!.stages[0]!.matchups.map((matchup) => matchup.isBye)).toEqual([
      false,
      true,
    ]);
    expect(cup!.teams).toHaveLength(3);
  });

  it("meldet Unbekanntes und Ungueltiges verstaendlich", async () => {
    const get = async (path: string) => {
      const response = await fetch(baseUrl + path);
      return [response.status, Object.keys(await response.json())];
    };
    expect(await get("/api/gibtsnicht")).toEqual([404, ["message"]]);
    expect(await get("/api/competitions/nix")).toEqual([404, ["message"]]);
    expect(await get("/api/games/abc")).toEqual([422, ["message"]]);
    expect(await get("/api/games?limit=9999")).toEqual([422, ["message"]]);
    expect(
      (await (await fetch(`${baseUrl}/api/games?limit=9999`)).json()).message,
    ).toContain("limit");
    const broken = await fetch(`${baseUrl}/api/games`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });
    expect([broken.status, Object.keys(await broken.json())]).toEqual([
      400,
      ["message"],
    ]);
    expect((await get("/api/games?deleted=true"))[0]).toBe(403);
  });
});

describe("Offene Spiele", () => {
  it("traegt ein, erkennt bekannte Spieler und legt neue an", async () => {
    const before = await db.player.count();
    const game = await create(openGame());
    expect(await db.player.count()).toBe(before + 1);
    expect(game.playedAt).toEqual(new Date("2026-12-01T20:00:00Z"));
    expect(
      game.sides.map((side) => side.players.map(({ player }) => player?.name)),
    ).toEqual([["Anna Alt", "Neu Ling"], ["Cem Blau"]]);
  });

  it("verwechselt aehnliche Namen nicht", async () => {
    const before = await db.player.count();
    const game = await create(
      openGame({
        sides: [
          { score: 1, players: [{ name: "rené rot", score: 1 }] },
          { score: 0, players: [{ name: "RENE ROT", score: 0 }] },
        ],
      }),
    );
    expect(game.sides.map((side) => side.players[0]!.player!.name)).toEqual([
      "René Rot",
      "Rene Rot",
    ]);
    expect(await db.player.count()).toBe(before);
  });

  it("legt dieselbe Anfrage nur einmal an, auch gleichzeitig", async () => {
    const id = crypto.randomUUID();
    const before = await db.game.count();
    await Promise.all([create(openGame({ id })), create(openGame({ id }))]);
    await create(openGame({ id }));
    expect(await db.game.count()).toBe(before + 1);
  });

  it("speichert Wuerfe und lehnt unpassende ab", async () => {
    const hit = {
      type: "hit" as const,
      data: { cupIndex: 3 },
      side: 1 as const,
      position: 0,
      time: new Date("2026-12-01T20:05:00Z"),
    };
    const game = await create(
      openGame({
        events: [hit],
        recording: { engineVersion: 1, actions: [{ any: 1 }] },
      }),
    );
    expect(game.events).toEqual([hit]);
    expect(game.hasEvents).toBe(true);
    await expect(
      create(openGame({ events: [{ ...hit, position: 1 }] })),
    ).rejects.toThrow("400");
    await expect(
      create(openGame({ events: [{ ...hit, data: { cupIndex: 42 } }] })),
    ).rejects.toThrow("422");
  });

  it("lehnt widerspruechliche Eingaben ab, ohne etwas zu speichern", async () => {
    const before = [await db.game.count(), await db.player.count()];
    const side = (name: string, score: number, total = score) => ({
      score: total,
      players: [{ name, score }],
    });
    await expect(
      create(openGame({ sides: [side("X", 5, 6), side("Y", 1)] })),
    ).rejects.toThrow("422");
    await expect(
      create(openGame({ sides: [side("X", 0.3), side("Y", 1)] })),
    ).rejects.toThrow("422");
    await expect(
      create(openGame({ sides: [side("X", 5), side("x ", 1)] })),
    ).rejects.toThrow("400");
    await expect(create(openGame({ endedAt: new Date(0) }))).rejects.toThrow(
      "400",
    );
    expect([await db.game.count(), await db.player.count()]).toEqual(before);
  });

  it("rundet ungefaehre Orte und erkennt feste Orte", async () => {
    const approx = await create(
      openGame({
        location: {
          name: "Nord",
          address: null,
          lat: 51.123456,
          lng: 7.654321,
          approx: true,
        },
      }),
    );
    expect(approx.location).toMatchObject({
      lat: 51.12,
      lng: 7.65,
      approx: true,
    });
    const place = await db.location.findFirstOrThrow({
      where: { isFixed: true },
    });
    const fixed = await create(
      openGame({
        location: {
          name: "Handy",
          address: null,
          lat: place.lat,
          lng: place.lng,
          approx: false,
        },
      }),
    );
    expect(fixed.location?.name).toBe(place.name);
    // GPS schwankt: gleicher Name in der Naehe ist derselbe Ort, ein anderer Name nicht
    const at = (name: string, lat: number) =>
      create(
        openGame({
          location: { name, address: null, lat, lng: 9, approx: false },
        }),
      );
    const [bar, sameBar, otherBar, farBar] = [
      await at("Bar", 50),
      await at("Bar", 50.0002),
      await at("Kneipe", 50),
      await at("Bar", 50.01),
    ];
    expect(sameBar.location!.id).toBe(bar.location!.id);
    expect(
      new Set([bar, otherBar, farBar].map(({ location }) => location!.id)).size,
    ).toBe(3);
    const nord = await create(
      openGame({
        location: {
          name: "Nord",
          address: null,
          lat: 51.14,
          lng: 7.66,
          approx: true,
        },
      }),
    );
    expect(nord.location!.id).toBe(approx.location!.id);
  });

  it("zaehlt Spiele, Treffer und beste Spieler je Ort", async () => {
    const side = (name: string, score: number) => ({
      score,
      players: [{ name, score }],
    });
    const location = {
      name: "Tresen",
      address: null,
      lat: 48,
      lng: 11,
      approx: false,
    };
    const games = [
      await create(
        openGame({
          location,
          playedAt: new Date(),
          sides: [side("Ort Eins", 10), side("Ort Zwei", 5)],
        }),
      ),
    ];
    for (const score of [4, 12])
      games.push(
        await create(
          openGame({
            location,
            sides: [side("Ort Eins", 10), side("Ort Zwei", score)],
          }),
        ),
      );
    const { id } = games[0]!.location!;
    expect(
      (await guest.places.get()).data!.find((place) => place.id === id),
    ).toMatchObject({
      name: "Tresen",
      isFixed: false,
      games: 3,
      gamesToday: 1,
    });
    expect((await guest.places({ id }).get()).data).toMatchObject({
      playerCount: 2,
      hits: 51,
      minGames: 3,
      best: [
        { player: { name: "Ort Eins" }, rank: 1, games: 3, wins: 2 },
        { rank: 2, wins: 1 },
      ],
    });
    expect(
      (await guest.games.get({ query: { locationId: id } })).data!.total,
    ).toBe(3);
    expect(
      (await guest.players({ slug: "ort-zwei" }).places.get()).data,
    ).toMatchObject([
      { place: { id }, games: 3, wins: 1, losses: 2, isBest: false },
    ]);
    expect((await guest.places({ id: crypto.randomUUID() }).get()).status).toBe(
      404,
    );
  });
});

describe("Bremse beim Eintragen", () => {
  const post = (client: Api["guest"], id?: string, score = 10) =>
    client.games.post({
      id,
      playedAt: new Date(),
      cupColors: [],
      sides: [
        { score, players: [{ name: "Bremse Eins", score }] },
        { score: 3, players: [{ name: "Bremse Zwei", score: 3 }] },
      ],
    });

  it("laesst drei Spiele je Minute und Adresse zu", async () => {
    const client = api.guestFrom("9.9.9.1");
    const id = crypto.randomUUID();
    const results = await Promise.all([
      post(client, id),
      ...Array.from({ length: 4 }, () => post(client)),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([
      200, 200, 200, 429, 429,
    ]);
    expect((await post(client)).error?.value).toMatchObject({
      message: expect.stringMatching(
        /^Zu viele Spiele auf einmal, bitte in .+ nochmal probieren$/,
      ),
    });

    const saved = results.find(({ data }) => data)!.data!.id;
    expect((await post(client, saved)).status).toBe(200); // Wiederholung
    expect((await post(api.guestFrom("9.9.9.2"))).status).toBe(200);
  });

  it("zaehlt abgelehnte Eingaben nicht und bremst den Admin nicht", async () => {
    const client = api.guestFrom("9.9.9.3");
    const same = { score: 5, players: [{ name: "Bremse Eins", score: 5 }] };
    for (let i = 0; i < 4; i++)
      expect(
        (
          await client.games.post({
            playedAt: new Date(),
            cupColors: [],
            sides: [same, same],
          })
        ).status,
      ).toBe(400);
    expect((await post(client)).status).toBe(200);
    for (let i = 0; i < 5; i++)
      expect((await post(api.admin)).status).toBe(200);
  });

  it("bremst auch Shots", async () => {
    const client = api.guestFrom("9.9.9.4");
    const statuses = [];
    for (let i = 0; i < 6; i++)
      statuses.push(
        (
          await client.shots.post({
            shots: [{ name: "Bremse Eins" }],
            isDrunk: false,
          })
        ).status,
      );
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });
});

describe("Statistik", () => {
  it("rechnet nach Eintragen, Bearbeiten und Loeschen neu", async () => {
    const getStats = async () =>
      (await guest.players({ slug: "stat-eins" }).get({ query: {} })).data;
    const side = (name: string, score: number) => ({
      score,
      players: [{ name, score }],
    });
    const game = await create(
      openGame({ sides: [side("Stat Eins", 10), side("Stat Zwei", 5)] }),
    );
    expect(game.elo?.map(([player]) => Math.sign(player!.delta))).toEqual([
      1, -1,
    ]);
    expect(await getStats()).toMatchObject({
      gameCount: 1,
      elo: { games: 1, rank: null },
      stats: { wins: 1, opponents: [{ players: [{ name: "Stat Zwei" }] }] },
    });
    await admin
      .games({ id: game.id })
      .put(openGame({ sides: [side("Stat Eins", 5), side("Stat Zwei", 10)] }));
    expect(await getStats()).toMatchObject({ stats: { wins: 0, losses: 1 } });
    await admin.games({ id: game.id }).delete();
    expect(await getStats()).toMatchObject({
      gameCount: 0,
      elo: null,
      firstGameAt: null,
      stats: { games: 0 },
    });
    expect((await getStats())!.days).toEqual([]);
    const { data: players } = await guest.players.get();
    expect(
      players!.find((player) => player.name === "Stat Eins"),
    ).toMatchObject({ gameCount: 0, elo: null });
  });

  it("findet Spieler auch ueber alte Adressen", async () => {
    const { data: detail } = await guest
      .competitions({ slug: "league-2026-27-1" })
      .get();
    const team = detail!.teams[0]!;
    const getSlug = async (slug: string) =>
      (
        await guest
          .players({ slug: encodeURIComponent(slug) })
          .get({ query: {} })
      ).data?.player.slug;
    expect(await getSlug(team.name.replaceAll(" ", "-"))).toBe(
      team.players[0]!.slug,
    );
    const { data: created } = await guest.games.post(
      openGame({
        sides: [
          { score: 10, players: [{ name: "Jörn Süß", score: 10 }] },
          { score: 3, players: [{ name: "Stat Drei", score: 3 }] },
        ],
      }),
    );
    expect(created).not.toBeNull();
    expect(await getSlug("Jörn-Süß")).toBe("joern-suess");
    expect(
      (await guest.players({ slug: "joern-suess" }).get({ query: {} })).data!
        .days,
    ).toMatchObject([{ games: 1, wins: 1 }]);
  });

  it("liefert Rekorde, Abzeichen, Stellungen und Wuerfe", async () => {
    const side = (name: string, score: number) => ({
      score,
      players: [{ name, score }],
    });
    const throwAt = (cupIndex: number) => ({
      type: "hit" as const,
      side: 0 as const,
      position: 0,
      time: null,
      data: { cupIndex },
    });
    // Nacheinander: Bei gleicher Zeit waere die Reihenfolge der Spiele Zufall
    const at = (hour: number) => new Date(Date.UTC(2026, 11, 2, hour));
    // Nach dem ersten Treffer fehlt nur Becher 5
    await create(
      openGame({
        playedAt: at(18),
        sides: [side("Wurf Eins", 19), side("Wurf Zwei", 0)],
        events: [throwAt(4), throwAt(0)],
      }),
    );
    const { data } = await guest
      .players({ slug: "wurf-eins" })
      .achievements.get();
    expect(
      data!.records.find(({ key }) => key === "most-hits-1v1"),
    ).toMatchObject({
      own: 19,
      isHolder: true,
      holders: [{ name: "Wurf Eins" }],
    });
    expect(data!.badges.find(({ id }) => id === "shutout")).toMatchObject({
      isUnlocked: true,
    });
    expect(data!.formations).toEqual([{ name: "Arschlochbecher", count: 1 }]);
    expect(data!.titles).toEqual([]);
    expect(
      (await guest.players({ slug: "wurf-eins" }).get({ query: {} })).data!
        .throws,
    ).toMatchObject({ games: 1, throws: 2, hits: 2, bestStreak: 2 });
    const { data: duel } = await guest
      .players({ slug: "wurf-eins" })
      .duel({ other: "wurf-zwei" })
      .get();
    expect(duel).toEqual({
      against: { games: 1, wins: 1, losses: 0 },
      together: { games: 0, wins: 0, losses: 0 },
    });
    expect(
      (await guest.players({ slug: "niemand" }).achievements.get()).status,
    ).toBe(404);

    // Neu ist nur, was es ohne dieses Spiel nicht gaebe
    const next = await create(
      openGame({
        playedAt: at(19),
        sides: [side("Wurf Eins", 20), side("Wurf Drei", 1)],
      }),
    );
    const { data: fresh } = await guest
      .games({ id: next!.id })
      .achievements.get();
    expect(
      fresh!.map((entry) => [
        entry.player.name,
        entry.kind,
        entry.kind === "record"
          ? entry.key
          : entry.kind === "badge"
            ? entry.id
            : "",
      ]),
    ).toEqual([["Wurf Drei", "badge", "first-game"]]);
    const better = await create(
      openGame({
        playedAt: at(20),
        sides: [side("Wurf Drei", 21), side("Wurf Eins", 0)],
      }),
    );
    expect(
      (await guest.games({ id: better!.id }).achievements.get()).data,
    ).toMatchObject([
      {
        kind: "record",
        key: "most-hits-1v1",
        value: 21,
        player: { name: "Wurf Drei" },
      },
      { kind: "badge", id: "shutout", player: { name: "Wurf Drei" } },
    ]);
    expect(
      (await guest.games({ id: crypto.randomUUID() }).achievements.get())
        .status,
    ).toBe(404);
  });

  it("fasst Liga, Cup und den Monat fuer die Startseite zusammen", async () => {
    const side = (name: string, score: number) => ({
      score,
      players: [{ name, score }],
    });
    const before = (await guest.highlights.get()).data!.month;
    for (let index = 0; index < 12; index++)
      await create(
        openGame({
          playedAt: new Date(),
          sides: [side("Monat Eins", 10), side("Monat Zwei", 5)],
        }),
      );
    const { data } = await guest.highlights.get();
    expect(data!.leagues).toMatchObject([
      { season: "2026-27", division: 1, winnerName: null },
    ]);
    expect(data!.leagues[0]!.top[0]).toMatchObject({
      name: "4Fisch",
      place: 1,
      wins: 1,
      losses: 0,
      difference: 2,
    });
    expect(data!.cup).toMatchObject({
      round: "1. Runde",
      decided: 0,
      total: 1,
      winnerName: null,
      lastGame: null,
    });
    expect(data!.month).toMatchObject({
      month: new Date().getMonth(),
      isCurrent: true,
      games: (before?.isCurrent ? before.games : 0) + 12,
    });
    expect(data!.month!.top[0]).toMatchObject({
      player: { name: "Monat Eins" },
      games: 12,
      wins: 12,
    });
    // Das Turnier von 2020 hat kein Finale
    expect(data!.tournament).toBeNull();
  });

  it("liefert Tabellen, Rangliste und eine Fehlermeldung fuer Unbekanntes", async () => {
    const { data: standings } = await guest
      .competitions({ slug: "league-2026-27-1" })
      .standings.get();
    expect(standings!.tables[0]!.rows[0]).toMatchObject({ place: 1 });
    expect(standings!.ranking).toEqual([]);
    expect(
      (await guest.ranking.get({ query: { mode: "teams" } })).data,
    ).toEqual({ active: [], inactive: [] });
    expect(
      (await guest.players({ slug: "niemand" }).get({ query: {} })).status,
    ).toBe(404);
    expect(
      (await guest.competitions({ slug: "nix" }).standings.get()).status,
    ).toBe(404);
  });
});

describe("Bearbeiten und Loeschen", () => {
  it("verlangt eine Anmeldung", async () => {
    const { id } = await create(openGame());
    expect((await guest.games({ id }).put(openGame())).status).toBe(401);
    expect((await guest.games({ id }).delete()).status).toBe(401);
    expect((await guest.games({ id }).restore.post()).status).toBe(401);
  });

  it("behaelt beim Bearbeiten die Wuerfe", async () => {
    const hit = {
      type: "hit" as const,
      data: { cupIndex: 3 },
      side: 0 as const,
      position: 1,
      time: null,
    };
    const { id } = await create(openGame({ events: [hit] }));
    const sides: GameCreate["sides"] = [
      {
        score: 9,
        players: [
          { name: "Anna Alt", score: 5 },
          { name: "Ben Bunt", score: 4 },
        ],
      },
      { score: 10, players: [{ name: "", score: 10 }] },
    ];
    const { data: updated } = await admin
      .games({ id })
      .put(openGame({ sides }));
    expect(updated!.sides.map((side) => side.score)).toEqual([9, 10]);
    expect(updated!.sides[1].players[0]!.player).toBeNull();
    expect(updated!.events).toEqual([hit]);
    // Der Werfer auf Platz 2 darf nicht verschwinden
    const single: GameCreate["sides"] = [
      { score: 9, players: [{ name: "Anna Alt", score: 9 }] },
      sides[1],
    ];
    expect(
      (await admin.games({ id }).put(openGame({ sides: single }))).status,
    ).toBe(400);
  });

  it("blendet aus und stellt wieder her", async () => {
    const { id } = await create(openGame());
    const { data: deleted } = await admin.games({ id }).delete();
    expect(deleted!.deletedAt).toBeInstanceOf(Date);
    expect((await guest.games({ id }).get()).status).toBe(404);
    const { data: hidden } = await admin.games.get({
      query: { deleted: true },
    });
    expect(hidden!.games.map((game: Game) => game.id)).toContain(id);
    await admin.games({ id }).restore.post();
    expect((await guest.games({ id }).get()).status).toBe(200);
  });
});

describe("Wettbewerbe", () => {
  const getCup = async () => {
    const { data: cup } = await guest
      .competitions({ slug: "cup-2026-27" })
      .get();
    const stage = cup!.stages[0]!;
    const matchup = stage.matchups[0]!;
    const sides = (score1: number, score2: number): GameCreate["sides"] => [
      {
        teamId: matchup.team1Id,
        score: score1,
        players: [{ name: "", score: score1 }],
      },
      {
        teamId: matchup.team2Id,
        score: score2,
        players: [{ name: "", score: score2 }],
      },
    ];
    return { stageId: stage.id, matchupId: matchup.id, sides };
  };

  it("nimmt je Paarung nur ein Ergebnis an, auch gleichzeitig", async () => {
    const { sides, ...cup } = await getCup();
    await expect(
      create(openGame({ ...cup, sides: sides(5, 5) })),
    ).rejects.toThrow("400");
    const results = await Promise.allSettled([
      create(openGame({ ...cup, sides: sides(10, 5) })),
      create(openGame({ ...cup, sides: sides(3, 10) })),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);

    const first = results.find(
      (result) => result.status === "fulfilled",
    )!.value;
    expect(first.competition?.slug).toBe("cup-2026-27");
    expect(first.sides[0].players[0]!.player).not.toBeNull();
    // Nach dem Loeschen ist Platz fuer ein neues, dann laesst sich das alte nicht mehr wiederherstellen
    await admin.games({ id: first.id }).delete();
    await create(openGame({ ...cup, sides: sides(10, 1) }));
    expect((await admin.games({ id: first.id }).restore.post()).status).toBe(
      409,
    );
  });

  it("nimmt Ligaspiele nur von Teams der Liga an", async () => {
    const { data: league } = await guest
      .competitions({ slug: "league-2026-27-1" })
      .get();
    const stageId = league!.stages[0]!.id;
    const [team1, team2] = league!.teams.filter((team) => !team.withdrawn);
    const side = (teamId: string, score: number, name = "") => ({
      teamId,
      score,
      players: [{ name, score }],
    });
    const game = await create(
      openGame({ stageId, sides: [side(team1!.id, 10), side(team2!.id, 9)] }),
    );
    expect(game.sides[0].players[0]!.player!.name).toBe(
      team1!.players[0]!.name,
    );
    await expect(
      create(
        openGame({
          stageId,
          sides: [side(team1!.id, 10, "Fremd"), side(team2!.id, 9)],
        }),
      ),
    ).rejects.toThrow("400");
    const tournamentTeam = (
      await db.team.findFirstOrThrow({ where: { name: "A" } })
    ).id;
    await expect(
      create(
        openGame({
          stageId,
          sides: [side(team1!.id, 10), side(tournamentTeam, 9)],
        }),
      ),
    ).rejects.toThrow("400");
  });

  it("laesst Turnierergebnisse nur mit Recht eintragen", async () => {
    const matchup = await db.matchup.findFirstOrThrow({
      where: { stage: { type: "group" }, games: { none: {} } },
    });
    const player = { name: "", score: null };
    const game = openGame({
      stageId: matchup.stageId,
      matchupId: matchup.id,
      sides: [
        { teamId: matchup.team1Id, score: 10, players: [player, player] },
        { teamId: matchup.team2Id, score: 6, players: [player, player] },
      ],
    });
    await expect(create(game)).rejects.toThrow("401");
    expect((await create(game, admin)).stage?.type).toBe("group");
  });
});

describe("Wrapped", () => {
  const time = new Date(2022, 2, 5, 23);
  const play = (own: string, other: string, score: number, minutes: number) =>
    create(
      {
        playedAt: new Date(time.getTime() + minutes * 60_000),
        cupColors: [],
        sides: [
          { score: 10, players: [{ name: own, score: 10 }] },
          { score, players: [{ name: other, score }] },
        ],
      },
      admin,
    );

  it("fasst das Jahr eines Spielers zusammen", async () => {
    for (let index = 0; index < 12; index++)
      await play("Wrapped Sieger", "Wrapped Gegner", index ? 9 : 0, index * 20);
    const { data: all } = await guest.wrapped({ year: 2022 }).get();
    // Nach Mitternacht zaehlt noch zum selben Abend
    expect(all!.numbers).toMatchObject({
      games: 12,
      players: 2,
      newPlayers: 2,
      milesDue: 1,
      milesDone: 0,
      peakDay: { games: 12 },
    });
    expect(all!.numbers.peakDay!.label).toBe("Sa, 5. März");

    const { data: winner } = await guest
      .wrapped({ year: 2022 })({ slug: "wrapped-sieger" })
      .get();
    expect(winner).toMatchObject({
      games: 12,
      wins: 12,
      bestStreak: 12,
      days: 1,
      dayStreak: 1,
      activeMonth: 2,
      favoriteWeekday: 6,
      miles: { open: 0 },
      partner: null,
      biggestWin: { score: "10:0", players: [{ name: "Wrapped Gegner" }] },
      favoriteOpponent: { wins: 12, losses: 0 },
      nemesis: null,
    });
    expect(winner!.heatmap.length % 7).toBe(0);
    expect(winner!.heatmap.filter((games) => games >= 0)).toHaveLength(365);
    expect(winner!.type).not.toBeNull();
    const { data: loser } = await guest
      .wrapped({ year: 2022 })({ slug: "wrapped-gegner" })
      .get();
    expect(loser).toMatchObject({
      wins: 0,
      bestStreak: 0,
      biggestWin: null,
      miles: { open: 1 },
      nemesis: { losses: 12 },
    });
  });
  it("kennt nur Jahre und Spieler mit Spielen", async () => {
    expect((await guest.wrapped({ year: 2021 }).get()).status).toBe(404);
    expect(
      (await guest.wrapped({ year: 2022 })({ slug: "niemand" }).get()).status,
    ).toBe(404);
  });
});
