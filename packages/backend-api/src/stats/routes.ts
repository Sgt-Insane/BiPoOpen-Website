import { rankingQuerySchema, rankingSchema } from '@bipo/shared';
import { Elysia } from 'elysia';
import { getRanking } from './service';
import type { Stats } from './store';

export const rankingRoutes = (stats: Stats) => new Elysia({ prefix: '/ranking' })
    .get('/', async ({ query }) => getRanking(await stats.get(), query.mode), { query: rankingQuerySchema, response: rankingSchema });
