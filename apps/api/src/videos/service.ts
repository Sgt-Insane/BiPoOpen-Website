import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { createReadStream } from "node:fs";
import {
  MAX_PIECES,
  type GameVideo,
  type LiveState,
  type videoPieceSchema,
} from "@bipo/shared";
import {
  enqueueJob,
  getPieceFolder,
  getPiecePath,
  getPosterPath,
  getVideoPath,
  type Db,
} from "@bipo/db";
import type { z } from "zod";
import { ApiError } from "../errors";
import { gameInclude, toGame } from "../games/read";
import type { Stats } from "../stats/store";

// Meldet sich das Kamera-Handy nach dem letzten Stueck nicht mehr (Akku, App geschlossen), geht es ohne weiter
const WAIT_MS = 5 * 60 * 1000;

const enqueue = (db: Db, gameId: string, isFinished: boolean) =>
  enqueueJob(db, "highlights", {
    key: `highlights:${gameId}`,
    payload: { gameId, isFinished },
    runAt: new Date(Date.now() + (isFinished ? 0 : WAIT_MS)),
  });

export const savePiece = async (
  db: Db,
  folder: string,
  gameId: string,
  {
    video,
    startedAt,
    endedAt,
    cameraId,
    leftSide,
  }: z.infer<typeof videoPieceSchema>,
) => {
  const live = await db.liveGame.findUnique({
    where: { id: gameId },
    select: { state: true },
  });
  if (!live) throw new ApiError(404, "Dieses Live-Spiel gibt es nicht (mehr)");
  const { actions } = live.state as unknown as LiveState;
  if (!actions.length)
    throw new ApiError(409, "In diesem Spiel gibt es noch keinen Wurf");
  if ((await db.videoPiece.count({ where: { gameId } })) >= MAX_PIECES)
    throw new ApiError(409, "Für dieses Spiel gibt es schon genug Videos");
  const id = crypto.randomUUID();
  await mkdir(getPieceFolder(folder), { recursive: true });
  try {
    await writeFile(
      getPiecePath(folder, id),
      new Uint8Array(await video.arrayBuffer()),
    );
    await db.videoPiece.create({
      data: {
        id,
        gameId,
        cameraId,
        leftSide: Number(leftSide),
        startedAt: new Date(startedAt),
        endedAt: new Date(endedAt),
      },
    });
  } catch (error) {
    await rm(getPiecePath(folder, id), { force: true });
    throw error;
  }
  await enqueue(db, gameId, false);
};

// Alles hochgeladen: gleich schneiden
export const finishPieces = async (db: Db, gameId: string) => {
  if (await db.videoPiece.count({ where: { gameId } }))
    await enqueue(db, gameId, true);
};

const findVideo = async (db: Db, gameId: string, canSeeHidden: boolean) => {
  const video = await db.gameVideo.findUnique({
    where: { gameId },
    include: { game: { select: { deletedAt: true } } },
  });
  if (!video || ((video.hiddenAt || video.game.deletedAt) && !canSeeHidden))
    throw new ApiError(404, "Dieses Video gibt es nicht");
};

// "bytes=0-", "bytes=100-199" oder "bytes=-500". Alles andere: die ganze Datei
export const parseRange = (header: string | undefined, size: number) => {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header ?? "") ?? [];
  if (!from && !to) return null;
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  return start > end || start >= size ? ("invalid" as const) : { start, end };
};

// Das iPhone spielt nur Videos ab, die der Server stueckweise herausgibt (Range)
export const readVideo = async (
  db: Db,
  folder: string,
  gameId: string,
  canSeeHidden: boolean,
  range?: string,
) => {
  await findVideo(db, gameId, canSeeHidden);
  const path = getVideoPath(folder, gameId);
  const info = await stat(path).catch(() => null);
  if (!info) throw new ApiError(404, "Dieses Video gibt es nicht");
  const part = parseRange(range, info.size);
  if (part === "invalid")
    return new Response(null, {
      status: 416,
      headers: { "content-range": `bytes */${info.size}` },
    });
  const { start, end } = part ?? { start: 0, end: info.size - 1 };
  return new Response(
    Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream,
    {
      status: part ? 206 : 200,
      headers: {
        "content-type": "video/mp4",
        "content-length": String(end - start + 1),
        "accept-ranges": "bytes",
        ...(part && { "content-range": `bytes ${start}-${end}/${info.size}` }),
        // Kurz: Ein verstecktes Video soll nicht noch lange auf den Handys liegen
        "cache-control": "private, max-age=600",
        "x-content-type-options": "nosniff",
      },
    },
  );
};

export const readPoster = async (
  db: Db,
  folder: string,
  gameId: string,
  canSeeHidden: boolean,
) => {
  await findVideo(db, gameId, canSeeHidden);
  const bytes = await readFile(getPosterPath(folder, gameId)).catch(() => null);
  if (!bytes) throw new ApiError(404, "Dieses Bild gibt es nicht");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "private, max-age=600",
    },
  });
};

export const listVideos = async (
  db: Db,
  stats: Stats,
): Promise<GameVideo[]> => {
  const videos = await db.gameVideo.findMany({
    where: { game: { deletedAt: null } },
    include: { game: { include: gameInclude } },
    orderBy: { createdAt: "desc" },
  });
  const { gameElo } = await stats.get();
  return videos.map(({ game, seconds, bytes, hiddenAt, createdAt }) => ({
    game: toGame(game, gameElo),
    seconds,
    bytes,
    createdAt,
    isHidden: !!hiddenAt,
  }));
};

export const setVideoHidden = async (
  db: Db,
  gameId: string,
  isHidden: boolean,
) => {
  const { count } = await db.gameVideo.updateMany({
    where: { gameId },
    data: { hiddenAt: isHidden ? new Date() : null },
  });
  if (!count) throw new ApiError(404, "Dieses Video gibt es nicht");
};
