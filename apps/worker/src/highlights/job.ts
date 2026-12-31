import {
  copyFile,
  mkdir,
  mkdtemp,
  open,
  rename,
  rm,
  stat,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describeGame, getSideTitle } from "@bipo/api/gameMessage";
import type { Push } from "@bipo/api/push";
import {
  getLivePath,
  getPosterUrl,
  type Game,
  type LiveState,
} from "@bipo/shared";
import { getPiecePath, getPosterPath, getVideoPath, type Db } from "@bipo/db";
import { probe } from "../ffmpeg";
import type { JobHandler } from "../queue";
import { renderVideo, type Source } from "./render";
import { planVideo, type Piece } from "./scenes";

const MINUTE_MS = 60 * 1000;
// Eingetragen wird das Spiel oft erst ein paar Minuten nach dem letzten Wurf
const RECHECK_MS = 2 * MINUTE_MS;
// Solange kann nach dem letzten Stueck noch eins kommen, wenn sich das Handy nicht abgemeldet hat
const QUIET_MS = 5 * MINUTE_MS;
const GIVE_UP_MS = 24 * 60 * MINUTE_MS;
const KEEP_PIECES_MS = 3 * 24 * 60 * MINUTE_MS;

// Das Format gibt der Dateianfang vor, nicht ffmpeg: Sonst koennte eine Datei auf andere Dateien verweisen
const getFormat = async (path: string) => {
  const file = await open(path);
  try {
    const { buffer } = await file.read(Buffer.alloc(12), 0, 12, 0);
    if (buffer.toString("latin1", 4, 8) === "ftyp") return "mov";
    if (buffer.readUInt32BE(0) === 0x1a45dfa3) return "matroska";
    return null;
  } finally {
    await file.close();
  }
};

const removePieces = async (
  db: Db,
  folder: string,
  pieces: { id: string }[],
) => {
  for (const { id } of pieces)
    await rm(getPiecePath(folder, id), { force: true });
  await db.videoPiece.deleteMany({
    where: { id: { in: pieces.map(({ id }) => id) } },
  });
};
// Reste von abgebrochenen Spielen und gescheiterten Versuchen
export const removeOldPieces = async (db: Db, folder: string) =>
  removePieces(
    db,
    folder,
    await db.videoPiece.findMany({
      where: { createdAt: { lt: new Date(Date.now() - KEEP_PIECES_MS) } },
      select: { id: true },
    }),
  );

export const createHighlights =
  ({
    db,
    folder,
    push,
  }: {
    db: Db;
    folder: string;
    push: Pick<Push, "notifyGame">;
  }): JobHandler<"highlights"> =>
  async ({ gameId, isFinished }) => {
    const rows = await db.videoPiece.findMany({
      where: { gameId },
      orderBy: { createdAt: "asc" },
    });
    if (!rows.length) return;
    const quietFor = Date.now() - rows.at(-1)!.createdAt.getTime();
    const [saved, live] = await Promise.all([
      db.game.findUnique({ where: { id: gameId }, include: { video: true } }),
      db.liveGame.findUnique({ where: { id: gameId } }),
    ]);
    if (!saved && live && live.status !== "aborted" && quietFor < GIVE_UP_MS)
      return new Date(Date.now() + RECHECK_MS);
    if (!saved || saved.deletedAt || saved.video || !live) {
      await removePieces(db, folder, rows);
      return;
    }
    if (!isFinished && quietFor < QUIET_MS)
      return new Date(Date.now() + QUIET_MS - quietFor);

    const game = live.game as unknown as Game;
    const state = live.state as unknown as LiveState;
    const pieces: Piece[] = [];
    const sources = new Map<string, Source>();
    for (const row of rows) {
      const path = getPiecePath(folder, row.id);
      const type = await getFormat(path).catch(() => null);
      if (!type) continue;
      const input = ["-f", type, "-i", path];
      const info = await probe(input).catch(() => null);
      if (!info?.hasVideo) continue;
      const end = row.endedAt.getTime();
      // Vom Ende her gerechnet: Der Browser faengt manchmal spaeter an als verlangt, hoert aber puenktlich auf
      const start = info.seconds
        ? end - info.seconds * 1000
        : row.startedAt.getTime();
      sources.set(row.id, { input, startedAt: start, hasAudio: info.hasAudio });
      pieces.push({
        id: row.id,
        cameraId: row.cameraId,
        leftSide: row.leftSide,
        start,
        end,
      });
    }
    const clips = planVideo(game, state, pieces);
    if (!clips.length) {
      console.log(`${gameId}: zu wenige Szenen, kein Video`);
      await removePieces(db, folder, rows);
      return;
    }

    const startedAt = Date.now();
    const work = await mkdtemp(join(tmpdir(), "highlights-"));
    try {
      const [video, poster] = [join(work, "video.mp4"), join(work, "bild.jpg")];
      await renderVideo(clips, {
        game,
        cupColors: state.cupColors,
        sources,
        folder: work,
        video,
        poster,
      });
      const target = getVideoPath(folder, gameId);
      await mkdir(dirname(target), { recursive: true });
      // Erst fertig kopieren, dann umbenennen: So gibt es nie ein halbes Video
      for (const [from, to] of [
        [poster, getPosterPath(folder, gameId)],
        [video, target],
      ] as const) {
        await copyFile(from, `${to}.neu`);
        await rename(`${to}.neu`, to);
      }
      await db.gameVideo.create({
        data: {
          gameId,
          seconds: clips.reduce((sum, { seconds }) => sum + seconds, 0),
          bytes: (await stat(target)).size,
        },
      });
    } finally {
      await rm(work, { recursive: true, force: true });
    }
    console.log(
      `${gameId}: Highlights mit ${clips.length} Szenen in ${Math.round((Date.now() - startedAt) / 1000)} s`,
    );
    await removePieces(db, folder, rows);

    // Das Video steht schon: Klappt die Nachricht nicht, darf es nicht noch einmal geschnitten werden
    try {
      const { kind, place } = await describeGame(db, game);
      const url = getLivePath(gameId);
      await push.notifyGame({
        category: "highlights",
        isForEveryone: true,
        game,
        startedAt: saved.playedAt ?? new Date(),
        message: {
          title: `🎬 ${game.sides.map(getSideTitle).join(" gegen ")}`,
          body: `Highlights sind da · ${kind}${place ? `\n📍 ${place}` : ""}`,
          image: getPosterUrl(gameId),
          url,
          actions: [{ action: "video", title: "Video ansehen", url }],
        },
      });
    } catch (error) {
      console.error("Nachricht zu den Highlights:", error);
    }
  };
