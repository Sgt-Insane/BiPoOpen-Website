import { gameCreateSchema, gameDetailSchema, gameListSchema, gameQuerySchema, gameUpdateSchema, type Viewer } from '@bipo/shared';
import type { Db } from '@bipo/shared-db';
import { Elysia } from 'elysia';
import { z } from 'zod';
import { authPlugin } from '../auth/plugin';
import { ApiError } from '../errors';
import { getGame, listGames } from './read';
import { createGame, setGameDeleted, updateGame } from './write';

const params = z.object({ id: z.uuid() });
const canSeeDeleted = (viewer: Viewer) => viewer.permissions.includes('game.delete');

export const gameRoutes = (db: Db) => new Elysia({ prefix: '/games' })
    .use(authPlugin(db))
    .get('/', ({ query, viewer }) => {
        if (query.deleted && !canSeeDeleted(viewer)) throw new ApiError(403, 'Dafür fehlt dir das Recht');
        return listGames(db, query);
    }, { permission: null, query: gameQuerySchema, response: gameListSchema })
    .get('/:id', ({ params, viewer }) => getGame(db, params.id, canSeeDeleted(viewer)), { permission: null, params, response: gameDetailSchema })
    .post('/', async ({ body, viewer }) => getGame(db, (await createGame(db, body, viewer)).id, canSeeDeleted(viewer)),
        { permission: 'game.create', body: gameCreateSchema, response: gameDetailSchema })
    .put('/:id', async ({ params, body, viewer }) => {
        await updateGame(db, params.id, body, viewer);
        return getGame(db, params.id, false);
    }, { permission: 'game.edit', params, body: gameUpdateSchema, response: gameDetailSchema })
    .delete('/:id', async ({ params }) => {
        await setGameDeleted(db, params.id, true);
        return getGame(db, params.id, true);
    }, { permission: 'game.delete', params, response: gameDetailSchema })
    .post('/:id/restore', async ({ params }) => {
        await setGameDeleted(db, params.id, false);
        return getGame(db, params.id, true);
    }, { permission: 'game.delete', params, response: gameDetailSchema });
