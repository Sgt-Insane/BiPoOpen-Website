import { highlightsSchema, rankingQuerySchema, rankingSchema } from '@bipo/shared';
import { Elysia } from 'elysia';
import { getHighlights } from './highlights';
import { getRanking } from './service';
import type { Stats } from './store';

export const statsRoutes = (stats: Stats) => new Elysia()
    .get('/highlights', async () => getHighlights(await stats.get(), new Date()), { response: highlightsSchema })
    .get('/ranking', async ({ query }) => getRanking(await stats.get(), query.mode), { query: rankingQuerySchema, response: rankingSchema });
