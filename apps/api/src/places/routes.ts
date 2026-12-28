import {
  placeDetailSchema,
  placeInputSchema,
  placeMergeSchema,
  placeSchema,
} from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import { getPlaceDetail, getPlaces } from "../stats/places";
import type { Stats } from "../stats/store";
import { createPlace, deletePlace, mergePlaces, updatePlace } from "./write";

const params = z.object({ id: z.uuid() });
const answer = z.object({ id: z.uuid() });

export const placeRoutes = (db: Db, stats: Stats) => {
  const finish = async (change: Promise<string>) => {
    const id = await change;
    stats.invalidate();
    return { id };
  };
  const manage = { permission: "place.manage", response: answer } as const;
  return new Elysia()
    .use(authPlugin(db))
    .get("/places", async () => getPlaces(await stats.get(), new Date()), {
      response: z.array(placeSchema),
    })
    .get(
      "/places/:id",
      async ({ params }) => getPlaceDetail(await stats.get(), params.id),
      { params, response: placeDetailSchema },
    )
    .group("/manage/places", (group) =>
      group
        .post("/", ({ body }) => finish(createPlace(db, body)), {
          ...manage,
          body: placeInputSchema,
        })
        .put(
          "/:id",
          ({ params, body }) => finish(updatePlace(db, params.id, body)),
          { ...manage, params, body: placeInputSchema },
        )
        .post(
          "/:id/merge",
          ({ params, body }) =>
            finish(mergePlaces(db, params.id, body.intoPlaceId)),
          { ...manage, params, body: placeMergeSchema },
        )
        .delete("/:id", ({ params }) => finish(deletePlace(db, params.id)), {
          ...manage,
          params,
        }),
    );
};
