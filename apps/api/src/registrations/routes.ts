import {
  competitionDetailSchema,
  registrationCreateSchema,
  registrationSchema,
} from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import { getCompetition } from "../competitions/service";
import { createLimit, MINUTE } from "../limit";
import type { Media } from "../media/store";
import type { Stats } from "../stats/store";
import {
  acceptRegistration,
  createRegistration,
  deleteRegistration,
  listRegistrations,
} from "./service";

const params = z.object({ id: z.uuid() });

export const registrationRoutes = (db: Db, stats: Stats, media: Media) => {
  const limit = createLimit("Zu viele Anmeldungen auf einmal", [
    { max: 3, windowMs: 10 * MINUTE },
    { max: 10, windowMs: 60 * MINUTE },
  ]);
  return new Elysia()
    .use(authPlugin(db))
    .get(
      "/competitions/:slug/registrations",
      ({ params }) => listRegistrations(db, params.slug),
      { response: z.array(registrationSchema) },
    )
    .post(
      "/competitions/:slug/registrations",
      async ({ params, body, viewer, headers }) => {
        await limit.run({ viewer, headers }, () =>
          createRegistration(db, media, params.slug, body),
        );
        return listRegistrations(db, params.slug);
      },
      {
        permission: "registration.create",
        body: registrationCreateSchema,
        response: z.array(registrationSchema),
      },
    )
    .post(
      "/manage/registrations/:id/accept",
      async ({ params }) => {
        const slug = await acceptRegistration(db, params.id);
        stats.invalidate();
        return getCompetition(db, slug);
      },
      {
        permission: "competition.manage",
        params,
        response: competitionDetailSchema,
      },
    )
    .delete(
      "/manage/registrations/:id",
      async ({ params }) => {
        await deleteRegistration(db, media, params.id);
        return { ok: true };
      },
      {
        permission: "competition.manage",
        params,
        response: z.object({ ok: z.boolean() }),
      },
    );
};
