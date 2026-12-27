import { gameCreateSchema, gameDetailSchema, gameListSchema, gameQuerySchema, gameUpdateSchema, type Viewer } from '@bipo/shared';
import type { Db } from '@bipo/shared-db';
import { Elysia } from 'elysia';
import { z } from 'zod';
import { authPlugin } from '../auth/plugin';
import { ApiError } from '../errors';
import { createLimit, getAddress, MINUTE } from '../limit';
import type { Stats } from '../stats/store';
import { getGame, listGames } from './read';
import { createGame, setGameDeleted, updateGame } from './write';

const params = z.object({ id: z.uuid() });
const canSeeDeleted = (viewer: Viewer) => viewer.permissions.includes('game.delete');

// Eintragen geht ohne Konto, deshalb gebremst. Auf einer Feier haengen alle Handys am selben WLAN, also an derselben Adresse
const createGameLimit = () => createLimit('Zu viele Spiele auf einmal', [{ max: 3, windowMs: MINUTE }, { max: 30, windowMs: 60 * MINUTE }]);

export const gameRoutes = (db: Db, stats: Stats, limit = createGameLimit()) => new Elysia({ prefix: '/games' })
    .use(authPlugin(db))
    .get('/', ({ query, viewer }) => {
        if (query.deleted && !canSeeDeleted(viewer)) throw new ApiError(403, 'Dafür fehlt dir das Recht');
        return listGames(db, stats, query);
    }, { permission: null, query: gameQuerySchema, response: gameListSchema })
    .get('/:id', ({ params, viewer }) => getGame(db, stats, params.id, canSeeDeleted(viewer)), { permission: null, params, response: gameDetailSchema })
    .post('/', async ({ body, viewer, headers }) => {
        // Der Admin traegt am Turniertag viele Ergebnisse ein. Eine wiederholte Anfrage legt nichts Neues an
        const isFree = viewer.permissions.includes('competition.manage') || (!!body.id && !!await db.game.count({ where: { id: body.id } }));
        const undo = isFree ? undefined : limit.take(getAddress(headers));
        const id = await createGame(db, body, viewer).catch((error: unknown) => {
            undo?.();       // Abgelehnte Eingaben zaehlen nicht
            throw error;
        });
        stats.invalidate();
        return getGame(db, stats, id, canSeeDeleted(viewer));
    }, { permission: 'game.create', body: gameCreateSchema, response: gameDetailSchema })
    .put('/:id', async ({ params, body, viewer }) => {
        await updateGame(db, params.id, body, viewer);
        stats.invalidate();
        return getGame(db, stats, params.id, false);
    }, { permission: 'game.edit', params, body: gameUpdateSchema, response: gameDetailSchema })
    .delete('/:id', async ({ params }) => {
        await setGameDeleted(db, params.id, true);
        stats.invalidate();
        return getGame(db, stats, params.id, true);
    }, { permission: 'game.delete', params, response: gameDetailSchema })
    .post('/:id/restore', async ({ params }) => {
        await setGameDeleted(db, params.id, false);
        stats.invalidate();
        return getGame(db, stats, params.id, true);
    }, { permission: 'game.delete', params, response: gameDetailSchema });
