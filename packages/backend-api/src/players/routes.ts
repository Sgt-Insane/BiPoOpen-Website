import { playerAchievementsSchema, playerDuelSchema, playerListSchema, playerMergeSchema, playerPlacesSchema, playerProfileSchema, playerSchema, playerStatsQuerySchema, playerUpdateSchema } from '@bipo/shared';
import type { Db } from '@bipo/shared-db';
import { Elysia } from 'elysia';
import { z } from 'zod';
import { authPlugin } from '../auth/plugin';
import { getPlayerAchievements } from '../stats/achievements';
import { getPlayerPlaces } from '../stats/places';
import { getPlayerDuel, getPlayerList, getPlayerProfile } from '../stats/service';
import type { Stats } from '../stats/store';
import { mergePlayers, renamePlayer } from './write';

const params = z.object({ id: z.uuid() });

export const playerRoutes = (db: Db, stats: Stats) => {
    const finish = async <T>(change: Promise<T>) => {
        const result = await change;
        stats.invalidate();
        return result;
    };
    return new Elysia()
        .use(authPlugin(db))
        .get('/players', async () => getPlayerList(await stats.get()), { response: playerListSchema })
        .get('/players/:slug', async ({ params, query }) => getPlayerProfile(await stats.get(), params.slug, query), { query: playerStatsQuerySchema, response: playerProfileSchema })
        .get('/players/:slug/achievements', async ({ params }) => getPlayerAchievements(await stats.get(), params.slug), { response: playerAchievementsSchema })
        .get('/players/:slug/places', async ({ params }) => getPlayerPlaces(await stats.get(), params.slug, new Date()), { response: playerPlacesSchema })
        .get('/players/:slug/duel/:other', async ({ params }) => getPlayerDuel(await stats.get(), params.slug, params.other), { response: playerDuelSchema })
        .patch('/manage/players/:id', ({ params, body }) => finish(renamePlayer(db, params.id, body.name)), { permission: 'player.manage', params, body: playerUpdateSchema, response: playerSchema })
        .post('/manage/players/:id/merge', ({ params, body }) => finish(mergePlayers(db, params.id, body.intoPlayerId)), { permission: 'player.manage', params, body: playerMergeSchema, response: playerSchema });
};
