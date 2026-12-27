import { competitionDetailSchema, competitionSchema, standingsSchema } from '@bipo/shared';
import type { Db } from '@bipo/shared-db';
import { Elysia } from 'elysia';
import { z } from 'zod';
import { getCompetitionStandings } from '../stats/service';
import type { Stats } from '../stats/store';
import { getCompetition, listCompetitions } from './service';

export const competitionRoutes = (db: Db, stats: Stats) => new Elysia({ prefix: '/competitions' })
    .get('/', () => listCompetitions(db), { response: z.array(competitionSchema) })
    .get('/:slug', ({ params }) => getCompetition(db, params.slug), { response: competitionDetailSchema })
    .get('/:slug/standings', async ({ params }) => getCompetitionStandings(await stats.get(), params.slug), { response: standingsSchema });
