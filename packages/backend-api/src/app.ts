import { healthSchema } from '@bipo/shared';
import type { Db } from '@bipo/shared-db';
import { node } from '@elysiajs/node';
import { Elysia } from 'elysia';
import { authRoutes } from './auth/routes';
import { competitionRoutes } from './competitions/routes';
import { ApiError } from './errors';
import { gameRoutes } from './games/routes';
import { playerRoutes } from './players/routes';
import { rankingRoutes } from './stats/routes';
import { createStats } from './stats/store';

export const createApp = (db: Db, stats = createStats(db)) => new Elysia({ adapter: node(), prefix: '/api' })
    // Jeder Fehler hat dieselbe Form: { message }
    .onError(({ error, code, status }) => {
        if (error instanceof ApiError) return status(error.status, { message: error.message });
        if (code === 'NOT_FOUND') return status(404, { message: 'Diese Adresse gibt es nicht' });
        if (code === 'PARSE') return status(400, { message: 'Die Anfrage ist kein gültiges JSON' });
        if (code === 'VALIDATION' && error.type !== 'response') {
            const [issue] = error.all;
            return status(422, { message: issue ? `${issue.path}: ${issue.message}` : 'Ungültige Eingabe' });
        }
        console.error(error);
        return status(500, { message: 'Da ist etwas schiefgelaufen' });
    })
    .get('/health', async () => {
        await db.$queryRaw`SELECT 1`;
        return { status: 'ok' as const, time: Date.now() };
    }, { response: healthSchema })
    .use(authRoutes(db))
    .use(playerRoutes(stats))
    .use(rankingRoutes(stats))
    .use(competitionRoutes(db, stats))
    .use(gameRoutes(db, stats));

// Typ der API fuer die Frontends (packages/shared-frontend/app/composables/useApi.ts)
export type App = ReturnType<typeof createApp>;
