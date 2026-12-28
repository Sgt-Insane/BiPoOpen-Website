import {
  mileRunCreateSchema,
  milesSchema,
  playerDebtsSchema,
  type MileRunCreate,
} from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import { ApiError } from "../errors";
import { getMiles } from "../stats/miles";
import { findPlayer } from "../stats/service";
import type { Stats, StatsData } from "../stats/store";

const DAY_MS = 86_400_000;

const createRun = async (
  db: Db,
  data: StatsData,
  { playerId, gameId, completedAt }: MileRunCreate,
) => {
  if (!data.players.has(playerId))
    throw new ApiError(404, "Diesen Spieler gibt es nicht");
  if (
    gameId &&
    !getMiles(data).open.some(
      ({ player, gameIds }) =>
        player.id === playerId && gameIds.includes(gameId),
    )
  )
    throw new ApiError(409, "Für dieses Spiel ist keine Meile offen");
  // In Deutschland ist frueher Mitternacht als auf dem Server
  if (Date.parse(completedAt) > Date.now() + DAY_MS)
    throw new ApiError(400, "Das Datum liegt in der Zukunft");
  await db.mileRun.create({
    data: { playerId, gameId, completedAt: new Date(completedAt) },
  });
};

export const mileRoutes = (db: Db, stats: Stats) => {
  const finish = async (change: Promise<unknown>) => {
    await change;
    stats.invalidate();
    return getMiles(await stats.get());
  };
  return new Elysia()
    .use(authPlugin(db))
    .get("/miles", async () => getMiles(await stats.get()), {
      response: milesSchema,
    })
    .get(
      "/players/:slug/debts",
      async ({ params }) => {
        const data = await stats.get();
        const { id } = findPlayer(data, params.slug);
        return {
          miles:
            getMiles(data).open.find(({ player }) => player.id === id)?.gameIds
              .length ?? 0,
          shots: await db.shot.count({
            where: { playerId: id, drunkAt: null },
          }),
        };
      },
      { response: playerDebtsSchema },
    )
    .post(
      "/manage/miles",
      async ({ body }) => finish(createRun(db, await stats.get(), body)),
      {
        permission: "mile.write",
        body: mileRunCreateSchema,
        response: milesSchema,
      },
    )
    .delete(
      "/manage/miles/:id",
      ({ params }) =>
        finish(db.mileRun.deleteMany({ where: { id: params.id } })),
      {
        permission: "mile.write",
        params: z.object({ id: z.uuid() }),
        response: milesSchema,
      },
    );
};
