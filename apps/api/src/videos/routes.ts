import { gameVideoSchema, videoPieceSchema, type Viewer } from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import type { Stats } from "../stats/store";
import {
  finishPieces,
  listVideos,
  readPoster,
  readVideo,
  savePiece,
  setVideoHidden,
} from "./service";

const params = z.object({ id: z.uuid() });
const savedSchema = z.object({ isSaved: z.boolean() });
const canSeeHidden = (viewer: Viewer) =>
  viewer.permissions.includes("competition.manage");

// Highlight-Videos: Stuecke vom Kamera-Handy annehmen, fertige Videos zeigen. Geschnitten wird im Worker
export const videoRoutes = (db: Db, stats: Stats, folder: string) =>
  new Elysia()
    .use(authPlugin(db))
    // Eigener Weg statt des Schluessels vom Livestream: Die letzten Stuecke kommen erst nach seinem Ende
    .post(
      "/live/:id/pieces",
      async ({ params, body }) => {
        await savePiece(db, folder, params.id, body);
        return { isSaved: true };
      },
      {
        permission: "stream.start",
        params,
        body: videoPieceSchema,
        response: savedSchema,
      },
    )
    .post(
      "/live/:id/pieces/finish",
      async ({ params }) => {
        await finishPieces(db, params.id);
        return { isSaved: true };
      },
      { permission: "stream.start", params, response: savedSchema },
    )
    .get(
      "/games/:id/video",
      ({ params, viewer, headers }) =>
        readVideo(db, folder, params.id, canSeeHidden(viewer), headers.range),
      { permission: null, params },
    )
    .get(
      "/games/:id/video/poster",
      ({ params, viewer }) =>
        readPoster(db, folder, params.id, canSeeHidden(viewer)),
      { permission: null, params },
    )
    .get("/manage/videos", () => listVideos(db, stats), {
      permission: "competition.manage",
      response: z.array(gameVideoSchema),
    })
    .put(
      "/manage/videos/:id",
      async ({ params, body }) => {
        await setVideoHidden(db, params.id, body.isHidden);
        return { isSaved: true };
      },
      {
        permission: "competition.manage",
        params,
        body: z.object({ isHidden: z.boolean() }),
        response: savedSchema,
      },
    );
