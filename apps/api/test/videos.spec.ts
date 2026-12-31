import { mkdir, readdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { createLiveState } from "@bipo/shared";
import {
  claimJob,
  getPieceFolder,
  getPosterPath,
  getVideoPath,
} from "@bipo/db";
import { afterAll, beforeAll, expect, it } from "vitest";
import { parseRange } from "../src/videos/service";
import { startApi, type Api } from "./server";

let api: Api;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.stop());

const createLive = async (hasThrow: boolean) => {
  const { data } = await api.admin.live.post({
    sides: [{ players: [{ name: "Anna" }] }, { players: [{ name: "Ben" }] }],
    state: {
      ...createLiveState(),
      startSide: 0,
      startedAt: new Date(),
      actions: hasThrow
        ? [
            {
              type: "throw",
              player: 0,
              outcome: "miss",
              time: Date.now(),
              clock: "server",
            },
          ]
        : [],
    },
    device: { name: null, binding: { side: null, position: null } },
  });
  return data!.live.id;
};
const piece = () => ({
  video: new File(["video"], "stueck.mp4", { type: "video/mp4" }),
  startedAt: 1_000_000,
  endedAt: 1_012_000,
  cameraId: crypto.randomUUID(),
  leftSide: "1" as const,
});

it("nimmt Stuecke nur mit Recht an und stellt eine Aufgabe in die Schlange", async () => {
  const id = await createLive(true);
  expect(
    (await api.guest.live({ id }).pieces.post(piece())).error?.status,
  ).toBe(401);
  expect(
    (await api.admin.live({ id: crypto.randomUUID() }).pieces.post(piece()))
      .error?.status,
  ).toBe(404);
  expect(
    (await api.admin.live({ id: await createLive(false) }).pieces.post(piece()))
      .error?.status,
  ).toBe(409);
  for (let count = 0; count < 2; count++)
    expect(
      (await api.admin.live({ id }).pieces.post(piece())).error,
    ).toBeNull();
  expect(await readdir(getPieceFolder(api.mediaFolder))).toHaveLength(2);
  expect(await api.db.videoPiece.findFirst()).toMatchObject({
    gameId: id,
    leftSide: 1,
    startedAt: new Date(1_000_000),
  });
  // Eine Aufgabe je Spiel, erst einmal wartet sie auf weitere Stuecke
  expect(await api.db.job.count()).toBe(1);
  expect(await claimJob(api.db, ["highlights"], 1000)).toBeNull();
  await api.admin.live({ id }).pieces.finish.post();
  const job = await claimJob(api.db, ["highlights"], 60_000);
  expect(job).toMatchObject({
    payload: { gameId: id, isFinished: true },
    attempts: 1,
  });
  // Vergeben: Niemand sonst bekommt sie
  expect(await claimJob(api.db, ["highlights"], 1000)).toBeNull();
});

it("gibt Videos stueckweise heraus und versteckt sie ohne zu loeschen", async () => {
  const { data: game } = await api.admin.games.post({
    playedAt: new Date(),
    cupColors: [],
    sides: [
      { score: 10, players: [{ name: "Anna", score: null }] },
      { score: 7, players: [{ name: "Ben", score: null }] },
    ],
  });
  const id = game!.id;
  const url = `${api.baseUrl}/api/games/${id}/video`;
  expect(game!.hasVideo).toBe(false);
  expect((await fetch(url)).status).toBe(404);
  const path = getVideoPath(api.mediaFolder, id);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, "0123456789");
  await writeFile(getPosterPath(api.mediaFolder, id), "bild");
  await api.db.gameVideo.create({
    data: { gameId: id, seconds: 90, bytes: 10 },
  });

  const whole = await fetch(url);
  expect(whole.headers.get("content-length")).toBe("10");
  expect(await whole.text()).toBe("0123456789");
  const part = await fetch(url, { headers: { range: "bytes=2-4" } });
  expect(part.status).toBe(206);
  expect(part.headers.get("content-range")).toBe("bytes 2-4/10");
  expect(await part.text()).toBe("234");
  expect((await fetch(`${url}/poster`)).headers.get("content-type")).toBe(
    "image/jpeg",
  );
  expect((await api.guest.games({ id }).get()).data?.hasVideo).toBe(true);

  expect((await api.guest.manage.videos.get()).error?.status).toBe(401);
  await api.admin.manage.videos({ id }).put({ isHidden: true });
  expect((await fetch(url)).status).toBe(404);
  expect((await fetch(`${url}/poster`)).status).toBe(404);
  expect((await api.guest.games({ id }).get()).data?.hasVideo).toBe(false);
  const { data: videos } = await api.admin.manage.videos.get();
  expect(videos).toMatchObject([{ isHidden: true, seconds: 90, game: { id } }]);
  // Admins koennen es weiter ansehen, die Datei ist noch da
  const asAdmin = await fetch(url, { headers: { cookie: api.sessionCookie } });
  expect(await asAdmin.text()).toBe("0123456789");
  await api.admin.manage.videos({ id }).put({ isHidden: false });
  expect((await fetch(url)).status).toBe(200);
});

it("versteht die Angaben des Browsers zum Ausschnitt", () => {
  expect(parseRange(undefined, 10)).toBeNull();
  expect(parseRange("bytes=0-", 10)).toEqual({ start: 0, end: 9 });
  expect(parseRange("bytes=-3", 10)).toEqual({ start: 7, end: 9 });
  expect(parseRange("bytes=5-99", 10)).toEqual({ start: 5, end: 9 });
  expect(parseRange("bytes=10-", 10)).toBe("invalid");
});
