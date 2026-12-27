import { competitionDetailSchema, competitionSchema } from '@bipo/shared';
import type { Db } from '@bipo/shared-db';
import { Elysia } from 'elysia';
import { z } from 'zod';
import { getCompetition, listCompetitions } from './service';

export const competitionRoutes = (db: Db) => new Elysia({ prefix: '/competitions' })
    .get('/', () => listCompetitions(db), { response: z.array(competitionSchema) })
    .get('/:slug', ({ params }) => getCompetition(db, params.slug), { response: competitionDetailSchema });
