import { enqueueJob } from "@bipo/db";
import { createTestDb } from "@bipo/db/testing";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createWorker, type JobHandlers } from "../src/queue";

let test: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  test = await createTestDb();
});
afterAll(() => test.close());
beforeEach(async () => {
  await test.db.job.deleteMany();
});
const add = (key: string, runAt?: Date) =>
  enqueueJob(test.db, "highlights", {
    key,
    payload: { gameId: key, isFinished: true },
    runAt,
  });
const create = (highlights: JobHandlers["highlights"]) =>
  createWorker(test.db, { highlights });

it("arbeitet faellige Aufgaben einmal ab", async () => {
  const done: string[] = [];
  const worker = create(async ({ gameId }) => {
    done.push(gameId);
    return undefined;
  });
  await add("a");
  await add("a");
  await add("spaeter", new Date(Date.now() + 60_000));
  expect(await worker.runNext()).toBe(true);
  expect(await worker.runNext()).toBe(false);
  expect(done).toEqual(["a"]);
  expect((await test.db.job.findMany()).map(({ key }) => key)).toEqual([
    "spaeter",
  ]);
});

it("kommt spaeter wieder, wenn es noch zu frueh ist", async () => {
  const next = new Date(Date.now() + 60_000);
  await add("a");
  await create(async () => next).runNext();
  expect(await test.db.job.findFirst()).toMatchObject({
    runAt: next,
    attempts: 0,
  });
});

it("verliert nichts, was waehrend der Arbeit neu dazukommt", async () => {
  await add("a");
  await create(async () => {
    await add("a");
    return undefined;
  }).runNext();
  expect(await test.db.job.count({ where: { claimId: null } })).toBe(1);
});

it("versucht es nach einem Fehler erneut und gibt irgendwann auf", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const worker = create(async () => {
    throw new Error("kaputt");
  });
  await add("a");
  for (let count = 0; count < 4; count++) {
    expect(await worker.runNext()).toBe(true);
    await test.db.job.updateMany({ data: { runAt: new Date(0) } });
  }
  expect(await worker.runNext()).toBe(false);
  expect(await test.db.job.findFirst()).toMatchObject({
    error: "Error: kaputt",
    failedAt: expect.any(Date),
  });
  log.mockRestore();
});
