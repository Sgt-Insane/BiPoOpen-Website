import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword, verifyPassword, type Db } from "../src/index";
import type { LegacyData, LegacyGame } from "../src/import/legacy";
import { load } from "../src/import/load";
import { getLeagueLogoRef, loadMedia } from "../src/import/media";
import { report } from "../src/import/report";
import { getEvents, transform } from "../src/import/transform";
import { migrate } from "../src/migrate";
import {
  createTestDb,
  migrationsFolder,
  startTestServer,
} from "../src/testing";

const game = (
  id: string,
  names: [string[], string[]],
  scores: [number[], number[]],
  extra: Partial<LegacyGame> = {},
): LegacyGame => ({
  _id: id,
  team1: {
    players: names[0].map((name, index) => ({
      name,
      score: scores[0][index]!,
    })),
  },
  team2: {
    players: names[1].map((name, index) => ({
      name,
      score: scores[1][index]!,
    })),
  },
  time: 1_700_000_000_000 + Number(id.replace(/\D/g, "")),
  ...extra,
});

const league = { season: "2026-27", league: 1 };
const team = (id: string, players: [string, string]) => ({
  _id: id,
  name: `Team ${id}`,
  players,
});

const data: LegacyData = {
  openGames: [
    game(
      "o1",
      [
        ["Anna Alt", "Ben Bunt"],
        ["Cem Blau", ""],
      ],
      [
        [6, 4],
        [3.5, 4],
      ],
    ),
    // Gleiche Person in anderer Schreibweise
    game("o2", [["anna  alt "], ["Rene Rot"]], [[10], [2]]),
    game("o3", [["René Rot"], ["Cem Blau"]], [[1], [10]], {
      referee: "Unbekannt",
      turns: [
        { type: "miss", teamIndex: 0, playerIndex: 0, time: 10 },
        {
          type: "hit",
          teamIndex: 1,
          playerIndex: 0,
          time: 20,
          data: { cupIndex: 3 },
        },
      ],
      events: [
        { kind: "turnStart", teamIndex: 0, afterTurnIndex: 0, time: 5 },
        { kind: "reRack", teamIndex: 1, afterTurnIndex: 2 },
      ],
    }),
  ],
  leagueGames: [
    game("l1", [["4Fisch"], ["Hopfenstreife"]], [[10], [8]], league),
    game("l2", [["Wonne"], ["Ostgold"]], [[7], [10]], {
      season: "2026-27",
      cupId: "c1",
      cupRound: 0,
    }),
  ],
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
        team("a", ["Anna Alt", "Ben Bunt"]),
        team("b", ["Cem Blau", "Rene Rot"]),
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
          ],
        ],
      },
      koPhase: {
        matches: [
          [
            {
              _id: "m2",
              team1ID: "a",
              team2ID: "b",
              result: {
                team1Score: 4,
                team2Score: 10,
                team1Player1Score: 1,
                team1Player2Score: 3,
                team2Player1Score: 5,
                team2Player2Score: 5,
              },
            },
            { _id: "m3" },
          ],
        ],
      },
      settings: {
        trackPlayerShots: true,
        fixedGroupAmmount: "1",
        advancingTeamsPerGroup: 2,
      },
    },
  ],
  shots: [
    {
      _id: "s1",
      name: "Cem Blau",
      createdAt: 1_700_000_000_500,
      gameTime: 1_700_000_000_003,
    },
    { _id: "s2", name: "hopfenstreife", createdAt: 1_700_000_000_600 },
  ],
};

describe("transform", () => {
  const rows = transform(data);

  it("legt Schreibweisen zusammen, aehnliche Namen aber nicht", () => {
    expect(
      rows.players.filter((player) => player.name === "Anna Alt"),
    ).toHaveLength(1);
    expect(
      rows.players
        .filter((player) => player.slug.startsWith("rene-rot"))
        .map((player) => player.slug)
        .sort(),
    ).toEqual(["rene-rot", "rene-rot-2"]);
  });

  it("legt fuer den Teamnamen in einem Shot keinen Spieler an", () => {
    const team = rows.teams.find(({ name }) => name === "Hopfenstreife")!;
    expect(
      rows.players.some(({ name }) => name.toLowerCase() === "hopfenstreife"),
    ).toBe(false);
    expect(rows.shots[1]!.playerId).toBe(
      rows.teamMembers.find(({ teamId }) => teamId === team.id)!.playerId,
    );
  });

  it("korrigiert bekannte Schreibfehler", () => {
    const typo = transform({
      ...data,
      openGames: [
        game("o9", [["Luisa Wieneke"], ["luisa wienecke"]], [[10], [5]]),
      ],
    });
    expect(
      typo.players
        .filter((player) => player.name.startsWith("Luisa"))
        .map((player) => player.name),
    ).toEqual(["Luisa Wieneke"]);
  });

  it("vergibt bei jedem Lauf dieselben ids", () => {
    expect(transform(data)).toEqual(rows);
  });

  it("ordnet Ereignisse vor dem richtigen Wurf ein", () => {
    expect(getEvents(data.openGames[2]!).map((event) => event.type)).toEqual([
      "turnStart",
      "miss",
      "hit",
      "reRack",
    ]);
  });

  it("legt das naechste Turnier an", () => {
    expect(
      rows.competitions.filter(({ isNext }) => isNext).map(({ slug }) => slug),
    ).toEqual(["weck-bipo-open-2027"]);
  });

  it("lehnt unbekannte Wurfdaten ab", () => {
    const broken = {
      ...data.openGames[2]!,
      turns: [
        {
          type: "hit",
          teamIndex: 0,
          playerIndex: 0,
          time: 1,
          data: { cupIndex: 42 },
        },
      ],
    };
    expect(() => getEvents(broken)).toThrow();
  });
});

it("spielt jede Migration nur einmal ein", async () => {
  const { url, stop } = await startTestServer();
  expect(await migrate(url, migrationsFolder)).not.toHaveLength(0);
  expect(await migrate(url, migrationsFolder)).toHaveLength(0);
  await stop();
}, 15_000);

describe("Datenbank", () => {
  let testDb: Awaited<ReturnType<typeof createTestDb>>;
  let db: Db;

  beforeAll(async () => {
    testDb = await createTestDb(data);
    db = testDb.db;
  });
  afterAll(() => testDb?.close());

  it("prueft Passwoerter", async () => {
    const hash = await hashPassword("geheim");
    expect(hash).not.toContain("geheim");
    expect([
      await verifyPassword("geheim", hash),
      await verifyPassword("Geheim", hash),
    ]).toEqual([true, false]);
  });

  it("stimmt mit den alten Daten ueberein", async () => {
    expect(await report(db, data)).toEqual([]);
  });

  it("meldet Abweichungen im Pruefbericht", async () => {
    const changed = structuredClone(data);
    changed.openGames[0]!.team1.players[0]!.score = 5;
    expect((await report(db, changed)).join()).toContain("Spieler anna alt");
  });

  it("speichert ein Freilos als Paarung ohne Gegner", async () => {
    const byes = await db.matchup.findMany({
      where: { isBye: true },
      include: { team1: true },
    });
    expect(byes.map((bye) => [bye.team1?.name, bye.team2Id])).toEqual([
      ["4Fisch", null],
    ]);
  });

  it("verhindert ein Spiel, dessen Paarung aus einer anderen Stage stammt", async () => {
    const cupGame = await db.game.findFirstOrThrow({
      where: { stage: { type: "cup_round" } },
    });
    const other = await db.stage.findFirstOrThrow({ where: { type: "group" } });
    await expect(
      db.game.update({
        where: { id: cupGame.id },
        data: { stageId: other.id },
      }),
    ).rejects.toThrow();
  });

  it("uebernimmt Bilder und behaelt fruehere Logos", async () => {
    const folder = await mkdtemp(join(tmpdir(), "bipo-import-"));
    const to = join(folder, "media");
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );
    const [face, unknown, broken, logo, winterLogo] = Array.from(
      { length: 5 },
      () => crypto.randomUUID(),
    ) as [string, string, string, string, string];
    const files = new Map<string, Uint8Array>([
      ...[face, unknown, logo, winterLogo].map((id): [string, Uint8Array] => [
        id,
        png,
      ]),
      [broken, Buffer.from("kein Bild")],
    ]);
    const images = {
      players: {
        "anna alt": face,
        "Gibt Es Nicht": unknown,
        "Ben Bunt": broken,
      },
      logos: {
        [getLeagueLogoRef("Hopfenstreife.webp")]: logo,
        [getLeagueLogoRef("Lokomotive-Wiedenbrueck-Winter.webp")]: winterLogo,
      },
    };

    const problems = await loadMedia(db, data, images, files, to);
    expect(problems).toHaveLength(2);
    expect(
      (await db.player.findFirstOrThrow({ where: { name: "Anna Alt" } }))
        .imageId,
    ).toBe(face);
    expect(
      (await db.player.findFirstOrThrow({ where: { name: "Ben Bunt" } }))
        .imageId,
    ).toBeNull();
    expect(
      (await db.team.findMany({ where: { name: "Hopfenstreife" } })).every(
        (team) => team.logoId === logo,
      ),
    ).toBe(true);
    expect(
      await db.team.findMany({
        where: { winterLogoId: { not: null } },
        select: { name: true, winterLogoId: true },
      }),
    ).toEqual([{ name: "Lokomotive Wiedenbrück", winterLogoId: winterLogo }]);
    expect((await readdir(to)).sort()).toEqual(
      [face, unknown, logo, winterLogo].sort(),
    );
    await rm(folder, { recursive: true });
  });

  it("ersetzt beim erneuten Import alles ausser Konten und Push-Anmeldungen", async () => {
    const player = await db.player.findFirstOrThrow({
      where: { name: "Anna Alt" },
    });
    const games = await db.game.count();
    const user = await db.user.create({
      data: { name: "Sync", playerId: player.id },
    });
    await db.pushSubscription.create({
      data: {
        endpoint: "https://push.example/sync",
        p256dh: "a",
        auth: "b",
        preferences: {},
        follows: { create: { playerId: player.id } },
      },
    });
    await db.game.create({ data: {} });
    await db.player.create({ data: { name: "Nur hier", slug: "nur-hier" } });

    await load(db, transform(data));
    expect(await db.game.count()).toBe(games);
    expect(await db.player.count({ where: { slug: "nur-hier" } })).toBe(0);
    expect(await report(db, data)).toEqual([]);
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: user.id } })).playerId,
    ).toBe(player.id);
    expect(await db.pushFollow.count({ where: { playerId: player.id } })).toBe(
      1,
    );
  });
});
