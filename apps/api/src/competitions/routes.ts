import {
  competitionCreateSchema,
  competitionDetailSchema,
  competitionListSchema,
  competitionUpdateSchema,
  cupRoundInputSchema,
  groupsInputSchema,
  matchupInputSchema,
  standingsSchema,
  teamInputSchema,
} from "@bipo/shared";
import type { Db } from "@bipo/db";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "../auth/plugin";
import type { Media } from "../media/store";
import { getCompetitionStandings, getWinnerName } from "../stats/service";
import type { Stats } from "../stats/store";
import { getCompetition, listCompetitions } from "./service";
import {
  addCupRound,
  addTeam,
  createCompetition,
  deleteCompetition,
  removeCupRound,
  removeTeam,
  setGroups,
  setMatchup,
  updateCompetition,
  updateTeam,
} from "./write";

const params = z.object({ id: z.uuid() });

// Lesen ueber die Adresse (slug), Aendern ueber die id. Jede Aenderung antwortet mit dem neuen Stand
export const competitionRoutes = (db: Db, stats: Stats, media: Media) => {
  const finish = async (change: Promise<string>) => {
    const slug = await change;
    stats.invalidate();
    return getCompetition(db, slug);
  };
  const manage = {
    permission: "competition.manage",
    response: competitionDetailSchema,
  } as const;
  return new Elysia()
    .use(authPlugin(db))
    .get(
      "/competitions",
      async () => {
        const [competitions, data] = await Promise.all([
          listCompetitions(db),
          stats.get(),
        ]);
        return competitions.map((competition) => ({
          ...competition,
          winnerName: getWinnerName(data, competition.id),
        }));
      },
      { response: competitionListSchema },
    )
    .get(
      "/competitions/:slug",
      ({ params }) => getCompetition(db, params.slug),
      { response: competitionDetailSchema },
    )
    .get(
      "/competitions/:slug/standings",
      async ({ params }) =>
        getCompetitionStandings(await stats.get(), params.slug),
      { response: standingsSchema },
    )
    .group("/manage/competitions", (group) =>
      group
        .post("/", ({ body }) => finish(createCompetition(db, body)), {
          ...manage,
          body: competitionCreateSchema,
        })
        .patch(
          "/:id",
          ({ params, body }) => finish(updateCompetition(db, params.id, body)),
          { ...manage, params, body: competitionUpdateSchema },
        )
        .delete(
          "/:id",
          async ({ params }) => {
            await deleteCompetition(db, params.id);
            await media.removeUnused();
            stats.invalidate();
            return { ok: true };
          },
          {
            permission: "competition.manage",
            params,
            response: z.object({ ok: z.boolean() }),
          },
        )
        .post(
          "/:id/teams",
          ({ params, body }) => finish(addTeam(db, params.id, body)),
          { ...manage, params, body: teamInputSchema },
        )
        .put(
          "/:id/teams/:teamId",
          ({ params, body }) =>
            finish(updateTeam(db, params.id, params.teamId, body)),
          {
            ...manage,
            params: params.extend({ teamId: z.uuid() }),
            body: teamInputSchema,
          },
        )
        .delete(
          "/:id/teams/:teamId",
          ({ params }) => finish(removeTeam(db, params.id, params.teamId)),
          { ...manage, params: params.extend({ teamId: z.uuid() }) },
        )
        .put(
          "/:id/groups",
          ({ params, body }) => finish(setGroups(db, params.id, body)),
          { ...manage, params, body: groupsInputSchema },
        )
        .put(
          "/:id/matchups/:matchupId",
          ({ params, body }) =>
            finish(setMatchup(db, params.id, params.matchupId, body)),
          {
            ...manage,
            params: params.extend({ matchupId: z.uuid() }),
            body: matchupInputSchema,
          },
        )
        .post(
          "/:id/rounds",
          ({ params, body }) => finish(addCupRound(db, params.id, body)),
          { ...manage, params, body: cupRoundInputSchema },
        )
        .delete(
          "/:id/rounds/last",
          ({ params }) => finish(removeCupRound(db, params.id)),
          { ...manage, params },
        ),
    );
};
