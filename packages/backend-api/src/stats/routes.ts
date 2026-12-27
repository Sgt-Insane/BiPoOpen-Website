import { highlightsSchema, placeDetailSchema, placeSchema, rankingQuerySchema, rankingSchema } from '@bipo/shared';
import { Elysia } from 'elysia';
import { z } from 'zod';
import { getHighlights } from './highlights';
import { getPlaceDetail, getPlaces } from './places';
import { getRanking } from './service';
import type { Stats } from './store';

export const statsRoutes = (stats: Stats) => new Elysia()
    .get('/highlights', async () => getHighlights(await stats.get(), new Date()), { response: highlightsSchema })
    .get('/places', async () => getPlaces(await stats.get(), new Date()), { response: z.array(placeSchema) })
    .get('/places/:id', async ({ params }) => getPlaceDetail(await stats.get(), params.id), { params: z.object({ id: z.uuid() }), response: placeDetailSchema })
    .get('/ranking', async ({ query }) => getRanking(await stats.get(), query.mode), { query: rankingQuerySchema, response: rankingSchema });
