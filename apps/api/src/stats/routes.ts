import {
  highlightsSchema,
  rankingQuerySchema,
  rankingSchema,
  wrappedPlayerSchema,
  wrappedSchema,
} from "@bipo/shared";
import { Elysia } from "elysia";
import { z } from "zod";
import { getHighlights } from "./highlights";
import { getRanking } from "./service";
import type { Stats } from "./store";
import { getWrapped, getWrappedPlayer } from "./wrapped";

const yearSchema = z.coerce.number().int().min(2020).max(2100);

export const statsRoutes = (stats: Stats) =>
  new Elysia()
    .get(
      "/highlights",
      async () => getHighlights(await stats.get(), new Date()),
      { response: highlightsSchema },
    )
    .get(
      "/ranking",
      async ({ query }) => getRanking(await stats.get(), query.mode),
      { query: rankingQuerySchema, response: rankingSchema },
    )
    .get(
      "/wrapped/:year",
      async ({ params }) => getWrapped(await stats.get(), params.year),
      { params: z.object({ year: yearSchema }), response: wrappedSchema },
    )
    .get(
      "/wrapped/:year/:slug",
      async ({ params }) =>
        getWrappedPlayer(await stats.get(), params.year, params.slug),
      {
        params: z.object({ year: yearSchema, slug: z.string() }),
        response: wrappedPlayerSchema,
      },
    );
