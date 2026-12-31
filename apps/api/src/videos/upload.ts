// VORUEBERGEHEND: fertige Highlight-Videos von Hand hochladen, fuer Spiele vor der Automatik. Zum Entfernen loeschen:
// diese Datei, ihren Eintrag in app.ts, apps/api/test/videoUpload.spec.ts und im Admin VideoUpload.vue samt Eintrag in GameVideos.vue
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { getPosterPath, getVideoPath, type Db } from "@bipo/db";
import { MAX_PIECE_BYTES } from "@bipo/shared";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import { ApiError } from "../errors";

export const videoUploadRoutes = (db: Db, folder: string) =>
  new Elysia().use(authPlugin(db)).post(
    "/manage/videos/:id/upload",
    async ({ params: { id }, body }) => {
      const game = await db.game.findUnique({
        where: { id },
        select: { deletedAt: true, video: { select: { gameId: true } } },
      });
      if (!game || game.deletedAt)
        throw new ApiError(404, "Dieses Spiel gibt es nicht");
      if (game.video)
        throw new ApiError(409, "Zu diesem Spiel gibt es schon ein Video");
      const [video, poster] = await Promise.all(
        [body.video, body.poster].map(async (file) =>
          Buffer.from(await file.arrayBuffer()),
        ),
      );
      if (
        video!.toString("latin1", 4, 8) !== "ftyp" ||
        poster!.readUInt16BE(0) !== 0xffd8
      )
        throw new ApiError(400, "Es fehlt ein MP4-Video oder ein JPG-Bild");
      const path = getVideoPath(folder, id);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, video!);
      await writeFile(getPosterPath(folder, id), poster!);
      await db.gameVideo.create({
        data: { gameId: id, seconds: body.seconds, bytes: video!.length },
      });
      return { isSaved: true };
    },
    {
      permission: "competition.manage",
      params: z.object({ id: z.uuid() }),
      body: z.object({
        video: z.file().min(12).max(MAX_PIECE_BYTES),
        poster: z.file().min(12).max(400_000),
        seconds: z.coerce.number().positive(),
      }),
      response: z.object({ isSaved: z.boolean() }),
    },
  );
