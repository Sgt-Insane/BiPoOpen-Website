import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLiveState, type KnechtAction } from "@bipo/shared";
import {
  getPieceFolder,
  getPiecePath,
  getPosterPath,
  getVideoPath,
} from "@bipo/db";
import { createTestDb } from "@bipo/db/testing";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { probe } from "../src/ffmpeg";
import { createHighlights } from "../src/highlights/job";

const { FFMPEG = "ffmpeg" } = process.env;
const hasFfmpeg = spawnSync(FFMPEG, ["-version"]).status === 0;

let test: Awaited<ReturnType<typeof createTestDb>>;
let folder: string;
beforeAll(async () => {
  test = await createTestDb();
  folder = await mkdtemp(join(tmpdir(), "worker-"));
  await mkdir(getPieceFolder(folder), { recursive: true });
});
afterAll(async () => {
  await test.close();
  await rm(folder, { recursive: true, force: true });
});

const START = Date.UTC(2026, 11, 30, 20);
const createHit = (seconds: number, cup: number): KnechtAction => ({
  type: "throw",
  player: 0,
  outcome: "hit",
  cup,
  time: START + seconds * 1000,
  clock: "server",
});
const createGame = async (actions: KnechtAction[]) => {
  const sides = ["Anna", "Ben"].map((name) => ({
    team: null,
    score: 0,
    players: [{ player: { name }, score: 0 }],
  }));
  const { id } = await test.db.liveGame.create({
    data: {
      game: { stage: null, location: null, sides },
      state: { ...createLiveState(), startSide: 0, actions },
    },
  });
  return id;
};
const save = (id: string) =>
  test.db.game.create({
    data: {
      id,
      playedAt: new Date(START),
      sides: { create: [0, 1].map((side) => ({ side, score: 0 })) },
    },
  });
const addPiece = async (gameId: string, from: number, to: number) => {
  const { id } = await test.db.videoPiece.create({
    data: {
      gameId,
      cameraId: gameId,
      leftSide: 1,
      startedAt: new Date(START + from * 1000),
      endedAt: new Date(START + to * 1000),
    },
  });
  if (hasFfmpeg)
    execFileSync(FFMPEG, [
      ...["-v", "error", "-f", "lavfi", "-i"],
      `testsrc2=size=640x360:rate=30:duration=${to - from}`,
      ...["-f", "lavfi", "-i", `sine=duration=${to - from}`],
      ...["-c:v", "libx264", "-preset", "ultrafast", "-f", "mp4"],
      getPiecePath(folder, id),
    ]);
};
const create = () => {
  const notifyGame = vi.fn(async () => {});
  return {
    notifyGame,
    run: createHighlights({ db: test.db, folder, push: { notifyGame } }),
  };
};

it("wartet, bis das Spiel eingetragen ist und keine Stuecke mehr kommen", async () => {
  const gameId = await createGame([]);
  const { run } = create();
  // Ohne Stuecke gibt es nichts zu tun
  expect(await run({ gameId, isFinished: false })).toBeUndefined();
  await addPiece(gameId, 0, 1);
  expect(await run({ gameId, isFinished: true })).toBeInstanceOf(Date);
  await save(gameId);
  expect(await run({ gameId, isFinished: false })).toBeInstanceOf(Date);
  // Fertig, aber zu wenige Szenen: aufraeumen, kein Video
  expect(await run({ gameId, isFinished: true })).toBeUndefined();
  expect(await test.db.videoPiece.count()).toBe(0);
  expect(await test.db.gameVideo.count()).toBe(0);
  expect(await readdir(getPieceFolder(folder))).toEqual([]);
});

it.skipIf(!hasFfmpeg)(
  "schneidet ein Video, meldet es einmal und raeumt auf",
  { timeout: 120_000 },
  async () => {
    const miss = (seconds: number): KnechtAction => ({
      type: "throw",
      player: 0,
      outcome: "miss",
      time: START + seconds * 1000,
      clock: "server",
    });
    const gameId = await createGame([
      createHit(20, 0),
      miss(24),
      createHit(50, 3),
      { ...createHit(54, 3), extraCups: [4, 5] } as KnechtAction,
      miss(70),
      miss(74),
      createHit(100, 6),
      { ...createHit(104, 6), extraCups: [7, 8] } as KnechtAction,
    ]);
    await save(gameId);
    // Die erste Szene liegt in zwei Stuecken
    for (const [from, to] of [
      [10, 18],
      [17, 25],
      [43, 59],
      [93, 109],
    ])
      await addPiece(gameId, from!, to!);
    const { run, notifyGame } = create();
    await run({ gameId, isFinished: true });

    const video = await test.db.gameVideo.findUniqueOrThrow({
      where: { gameId },
    });
    const info = await probe(["-i", getVideoPath(folder, gameId)]);
    expect(info).toMatchObject({ hasVideo: true, hasAudio: true });
    expect(Math.abs(info.seconds! - video.seconds)).toBeLessThan(0.2);
    expect(existsSync(getPosterPath(folder, gameId))).toBe(true);
    expect(notifyGame).toHaveBeenCalledOnce();
    expect(notifyGame).toHaveBeenCalledWith(
      expect.objectContaining({ category: "highlights", isForEveryone: true }),
    );
    expect(await readdir(getPieceFolder(folder))).toEqual([]);

    // Ein Nachzuegler schneidet nicht noch einmal
    await addPiece(gameId, 10, 12);
    await run({ gameId, isFinished: true });
    expect(notifyGame).toHaveBeenCalledOnce();
    expect(await test.db.videoPiece.count()).toBe(0);
  },
);
