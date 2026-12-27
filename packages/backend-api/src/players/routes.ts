import { playerListSchema, playerProfileSchema, playerStatsQuerySchema } from '@bipo/shared';
import { Elysia } from 'elysia';
import { getPlayerList, getPlayerProfile } from '../stats/service';
import type { Stats } from '../stats/store';

export const playerRoutes = (stats: Stats) => new Elysia({ prefix: '/players' })
    .get('/', async () => getPlayerList(await stats.get()), { response: playerListSchema })
    .get('/:slug', async ({ params, query }) => getPlayerProfile(await stats.get(), params.slug, query), { query: playerStatsQuerySchema, response: playerProfileSchema });
