import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readSnapshot } from "@bipo/db";
import { createTestDb, testData } from "@bipo/db/testing";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { syncFromLive } from "../src/tasks/sync";
import { startApi, type Api } from "./server";

// Kleinstes gueltiges PNG: 1 x 1 Pixel
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

let live: Api;
let staging: Awaited<ReturnType<typeof createTestDb>>;
let folder: string;
beforeAll(async () => {
  live = await startApi(testData);
  staging = await createTestDb();
  folder = await mkdtemp(join(tmpdir(), "bipo-sync-"));
});
afterAll(async () => {
  await live?.stop();
  await staging?.close();
  await rm(folder, { recursive: true, force: true });
});

it("uebernimmt den Stand der Live-Seite samt Bildern und behaelt ihn, wenn sie weg ist", async () => {
  const player = await live.db.player.findFirstOrThrow();
  const { data } = await live.admin["player-images"]({ id: player.id }).put({
    image: new File([PNG], "bild.png", { type: "image/png" }),
  });

  await syncFromLive(staging.db, folder, live.baseUrl);
  const expected = await readSnapshot(live.db);
  expect(expected.games.length).toBeGreaterThan(0);
  expect(await readSnapshot(staging.db)).toEqual(expected);
  expect(await readFile(join(folder, data!.imageId))).toEqual(PNG);

  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await syncFromLive(staging.db, folder, "http://127.0.0.1:1");
  expect(log).toHaveBeenCalledOnce();
  expect(await readSnapshot(staging.db)).toEqual(expected);
});
