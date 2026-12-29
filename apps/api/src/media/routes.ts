import { imageInputSchema, imageSchema } from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import { createLimit, MINUTE } from "../limit";
import type { Stats } from "../stats/store";
import { removePlayerImage, setPlayerImage, setTeamLogo } from "./service";
import type { Media } from "./store";

const params = z.object({ id: z.uuid() });
// Mit oder ohne Endung (getMediaUrl)
const fileParams = z.object({
  id: z
    .string()
    .transform((id) => id.replace(/\.webp$/, ""))
    .pipe(z.uuid()),
});

export const mediaRoutes = (db: Db, stats: Stats, media: Media) => {
  const limit = createLimit("Zu viele Bilder auf einmal", [
    { max: 5, windowMs: 10 * MINUTE },
    { max: 15, windowMs: 60 * MINUTE },
  ]);
  return new Elysia()
    .use(authPlugin(db))
    .get(
      "/media/:id",
      async ({ params }) => {
        const { mime, bytes } = await media.read(params.id);
        // Ein neues Bild bekommt eine neue id, die Adresse darf deshalb fuer immer im Browser bleiben
        return new Response(bytes, {
          headers: {
            "content-type": mime,
            "cache-control": "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
          },
        });
      },
      { params: fileParams },
    )
    .put(
      "/player-images/:id",
      async ({ params, body, viewer, headers }) => {
        const imageId = await limit.run({ viewer, headers }, () =>
          setPlayerImage(media, params.id, body.image),
        );
        stats.invalidate();
        return { imageId };
      },
      {
        permission: "player.image",
        params,
        body: imageInputSchema,
        response: imageSchema,
      },
    )
    .delete(
      "/player-images/:id",
      async ({ params, viewer, headers }) => {
        await limit.run({ viewer, headers }, () =>
          removePlayerImage(db, media, params.id),
        );
        stats.invalidate();
        return { ok: true };
      },
      {
        permission: "player.image",
        params,
        response: z.object({ ok: z.boolean() }),
      },
    )
    .put(
      "/manage/competitions/:id/teams/:teamId/logo",
      async ({ params, body }) => {
        const imageId = await setTeamLogo(
          media,
          params.id,
          params.teamId,
          body.image,
        );
        stats.invalidate();
        return { imageId };
      },
      {
        permission: "competition.manage",
        params: params.extend({ teamId: z.uuid() }),
        body: imageInputSchema,
        response: imageSchema,
      },
    );
};
