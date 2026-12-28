import {
  shotCreateSchema,
  shotQuerySchema,
  shotSchema,
  shotUpdateSchema,
  type Shot,
  type ShotCreate,
} from "@bipo/shared";
import type { Db, Prisma } from "@bipo/db";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import { ApiError } from "../errors";
import { createLimit, MINUTE } from "../limit";
import { findOrCreatePlayer, playerSelect } from "../players/service";
import type { Stats } from "../stats/store";

const include = {
  player: { select: playerSelect },
} satisfies Prisma.ShotInclude;
const toShot = ({
  id,
  player,
  gameId,
  teamName,
  opponentName,
  reason,
  createdAt,
  drunkAt,
}: Prisma.ShotGetPayload<{ include: typeof include }>): Shot => ({
  id,
  player,
  gameId,
  teamName,
  opponentName,
  reason,
  createdAt,
  drunkAt,
});

const createShots = (db: Db, { shots, gameId, isDrunk }: ShotCreate) =>
  db.$transaction(async (tx) => {
    const now = new Date();
    const created: Shot[] = [];
    for (const { name, teamName, opponentName } of shots) {
      const { id: playerId } = await findOrCreatePlayer(tx, name);
      created.push(
        toShot(
          await tx.shot.create({
            data: {
              playerId,
              gameId,
              teamName,
              opponentName,
              createdAt: now,
              drunkAt: isDrunk ? now : null,
            },
            include,
          }),
        ),
      );
    }
    return created;
  });

export const shotRoutes = (db: Db, stats: Stats) => {
  const createShotsLimit = createLimit("Zu viele Shots auf einmal", [
    { max: 5, windowMs: MINUTE },
    { max: 40, windowMs: 60 * MINUTE },
  ]);
  const updateLimit = createLimit("Zu viele Änderungen auf einmal", [
    { max: 30, windowMs: MINUTE },
    { max: 200, windowMs: 60 * MINUTE },
  ]);
  return new Elysia({ prefix: "/shots" })
    .use(authPlugin(db))
    .get(
      "/",
      async ({ query }) => {
        const drunkAt =
          query.open === undefined
            ? undefined
            : query.open
              ? null
              : { not: null };
        return (
          await db.shot.findMany({
            where: { drunkAt },
            include,
            orderBy: { createdAt: "desc" },
          })
        ).map(toShot);
      },
      { query: shotQuerySchema, response: z.array(shotSchema) },
    )
    .post(
      "/",
      async ({ body, viewer, headers }) => {
        const shots = await createShotsLimit.run({ viewer, headers }, () =>
          createShots(db, body),
        );
        stats.invalidate(); // es koennen neue Spieler dabei sein
        return shots;
      },
      {
        permission: "shot.write",
        body: shotCreateSchema,
        response: z.array(shotSchema),
      },
    )
    .patch(
      "/:id",
      ({ params, body, viewer, headers }) =>
        updateLimit.run({ viewer, headers }, async () => {
          const { count } = await db.shot.updateMany({
            where: { id: params.id },
            data: { drunkAt: body.isDrunk ? new Date() : null },
          });
          if (!count) throw new ApiError(404, "Diesen Shot gibt es nicht");
          return toShot(
            await db.shot.findUniqueOrThrow({
              where: { id: params.id },
              include,
            }),
          );
        }),
      {
        permission: "shot.write",
        params: z.object({ id: z.uuid() }),
        body: shotUpdateSchema,
        response: shotSchema,
      },
    );
};
