import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  hashPassword,
  loadSnapshot,
  readSnapshot,
  verifyPassword,
  type Db,
  type Snapshot,
} from "../src/index";
import { migrate } from "../src/migrate";
import {
  createTestDb,
  migrationsFolder,
  startTestServer,
  testData,
} from "../src/testing";

it("spielt jede Migration nur einmal ein", async () => {
  const { url, stop } = await startTestServer();
  expect(await migrate(url, migrationsFolder)).not.toHaveLength(0);
  expect(await migrate(url, migrationsFolder)).toHaveLength(0);
  await stop();
}, 15_000);

it("prueft Passwoerter", async () => {
  const hash = await hashPassword("geheim");
  expect(hash).not.toContain("geheim");
  expect([
    await verifyPassword("geheim", hash),
    await verifyPassword("Geheim", hash),
  ]).toEqual([true, false]);
});

describe("Datenbank", () => {
  let testDb: Awaited<ReturnType<typeof createTestDb>>;
  let db: Db;
  // So kommt der Abzug bei staging und local an
  const read = async () =>
    JSON.parse(JSON.stringify(await readSnapshot(db))) as Snapshot;

  beforeAll(async () => {
    testDb = await createTestDb(testData);
    db = testDb.db;
  });
  afterAll(() => testDb?.close());

  it("stellt mit einem Abzug alles wieder her, ausser Konten und Push-Anmeldungen", async () => {
    const player = await db.player.findFirstOrThrow({
      where: { name: "Anna Alt" },
    });
    const game = await db.game.findFirstOrThrow({ where: { stageId: null } });
    const image = await db.media.create({
      data: { mime: "image/png", width: 1, height: 1 },
    });
    await db.player.update({
      where: { id: player.id },
      data: { imageId: image.id },
    });
    await db.gameEvent.create({
      data: {
        gameId: game.id,
        seq: 0,
        type: "hit",
        side: 0,
        position: 0,
        data: { cup: 3 },
        time: new Date(),
      },
    });
    await db.mileRun.create({
      data: {
        playerId: player.id,
        gameId: game.id,
        completedAt: new Date("2026-12-01"),
      },
    });
    const user = await db.user.create({
      data: { email: "sync@example.com", playerId: player.id },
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

    const snapshot = await read();
    await db.game.create({ data: {} });
    await db.player.create({ data: { name: "Nur hier", slug: "nur-hier" } });
    await loadSnapshot(db, snapshot);

    expect(await read()).toEqual(snapshot);
    expect(snapshot.gameEvents).toHaveLength(1);
    expect(snapshot.mileRuns.map(({ gameId }) => gameId)).toContain(game.id);
    expect(snapshot.media).toHaveLength(1);
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: user.id } })).playerId,
    ).toBe(player.id);
    expect(await db.pushFollow.count({ where: { playerId: player.id } })).toBe(
      1,
    );
  });

  it("gibt nichts heraus, was nicht auf der Seite steht", async () => {
    const [user, player] = [
      await db.user.create({ data: { email: "eintrager@example.com" } }),
      await db.player.findFirstOrThrow(),
    ];
    const location = { name: "Geheimer Ort", lat: 1, lng: 2 };
    const deleted = await db.game.create({
      data: {
        deletedAt: new Date(),
        location: { create: location },
        sides: { create: { side: 0, score: 1 } },
        events: { create: { seq: 0, type: "hit", side: 0, data: {} } },
        mileRuns: {
          create: { playerId: player.id, completedAt: new Date() },
        },
      },
    });
    await db.game.create({ data: { createdById: user.id } });
    await db.playerAlias.create({
      data: { key: "frueherer name", playerId: player.id },
    });
    const text = JSON.stringify(await readSnapshot(db));
    for (const secret of [
      deleted.id,
      location.name,
      user.id,
      "createdById",
      "frueherer name",
      "push.example",
    ])
      expect(text).not.toContain(secret);
  });

  // Zuletzt: Nach dem Fehler schliesst die Testdatenbank die Verbindung
  it("verhindert ein Spiel, dessen Paarung aus einer anderen Stage stammt", async () => {
    const cupGame = await db.game.findFirstOrThrow({
      where: { stage: { type: "group" }, matchupId: { not: null } },
    });
    const other = await db.stage.findFirstOrThrow({
      where: { type: "cup_round" },
    });
    await expect(
      db.game.update({
        where: { id: cupGame.id },
        data: { stageId: other.id },
      }),
    ).rejects.toThrow();
  });
});
