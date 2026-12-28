import {
  gameCreateSchema,
  gameDetailSchema,
  gameListSchema,
  gameQuerySchema,
  gameUpdateSchema,
  newAchievementSchema,
  PUSH_ENDPOINT_HEADER,
  type Viewer,
} from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import { ApiError } from "../errors";
import { createLimit, MINUTE } from "../limit";
import { createGameMessage } from "../push/gameMessage";
import type { Push } from "../push/service";
import { getNewAchievements } from "../stats/newAchievements";
import type { Stats } from "../stats/store";
import { getGame, listGames } from "./read";
import { createGame, setGameDeleted, updateGame } from "./write";

const params = z.object({ id: z.uuid() });
const canSeeDeleted = (viewer: Viewer) =>
  viewer.permissions.includes("game.delete");

export const gameRoutes = (db: Db, stats: Stats, push: Push) => {
  // Eintragen geht ohne Konto, deshalb gebremst. Auf einer Feier haengen alle Handys am selben WLAN, also an derselben Adresse
  const limit = createLimit("Zu viele Spiele auf einmal", [
    { max: 3, windowMs: MINUTE },
    { max: 30, windowMs: 60 * MINUTE },
  ]);
  return new Elysia({ prefix: "/games" })
    .use(authPlugin(db))
    .get(
      "/",
      ({ query, viewer }) => {
        if (query.deleted && !canSeeDeleted(viewer))
          throw new ApiError(403, "Dafür fehlt dir das Recht");
        return listGames(db, stats, query);
      },
      { permission: null, query: gameQuerySchema, response: gameListSchema },
    )
    .get(
      "/:id",
      ({ params, viewer }) =>
        getGame(db, stats, params.id, canSeeDeleted(viewer)),
      { permission: null, params, response: gameDetailSchema },
    )
    .get(
      "/:id/achievements",
      async ({ params }) => getNewAchievements(await stats.get(), params.id),
      { permission: null, params, response: z.array(newAchievementSchema) },
    )
    .post(
      "/",
      async ({ body, viewer, headers }) => {
        const create = () => createGame(db, body, viewer);
        // Eine wiederholte Anfrage legt nichts Neues an
        const isRepeated =
          !!body.id && !!(await db.game.count({ where: { id: body.id } }));
        const id = await (isRepeated
          ? create()
          : limit.run({ viewer, headers }, create));
        stats.invalidate();
        const game = await getGame(db, stats, id, canSeeDeleted(viewer));
        // Nebenbei: Das Eintragen wartet nicht auf die Push-Dienste
        if (!isRepeated)
          void createGameMessage(db, game)
            .then(
              (message) =>
                message &&
                push.notifyGame(message, headers[PUSH_ENDPOINT_HEADER]),
            )
            .catch(console.error);
        return game;
      },
      {
        permission: "game.create",
        body: gameCreateSchema,
        response: gameDetailSchema,
      },
    )
    .put(
      "/:id",
      async ({ params, body, viewer }) => {
        await updateGame(db, params.id, body, viewer);
        stats.invalidate();
        return getGame(db, stats, params.id, false);
      },
      {
        permission: "game.edit",
        params,
        body: gameUpdateSchema,
        response: gameDetailSchema,
      },
    )
    .delete(
      "/:id",
      async ({ params }) => {
        await setGameDeleted(db, params.id, true);
        stats.invalidate();
        return getGame(db, stats, params.id, true);
      },
      { permission: "game.delete", params, response: gameDetailSchema },
    )
    .post(
      "/:id/restore",
      async ({ params }) => {
        await setGameDeleted(db, params.id, false);
        stats.invalidate();
        return getGame(db, stats, params.id, true);
      },
      { permission: "game.delete", params, response: gameDetailSchema },
    );
};
