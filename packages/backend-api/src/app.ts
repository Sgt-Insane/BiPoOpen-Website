import { healthSchema } from '@bipo/shared';
import type { Db } from '@bipo/shared-db';
import { node } from '@elysiajs/node';
import { Elysia } from 'elysia';
import { authRoutes } from './auth/routes';
import { competitionRoutes } from './competitions/routes';
import { ApiError } from './errors';
import { gameRoutes } from './games/routes';
import { mediaRoutes } from './media/routes';
import { createMedia } from './media/store';
import { mileRoutes } from './miles/routes';
import { placeRoutes } from './places/routes';
import { playerRoutes } from './players/routes';
import { registrationRoutes } from './registrations/routes';
import { shotRoutes } from './shots/routes';
import { statsRoutes } from './stats/routes';
import { createStats, type Stats } from './stats/store';

export const createApp = ({ db, mediaFolder, stats = createStats(db) }: { db: Db; mediaFolder: string; stats?: Stats }) => {
    const media = createMedia(db, mediaFolder);
    return new Elysia({ adapter: node(), prefix: '/api' })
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
        .use(playerRoutes(db, stats, media))
        .use(statsRoutes(stats))
        .use(competitionRoutes(db, stats, media))
        .use(gameRoutes(db, stats))
        .use(mileRoutes(db, stats))
        .use(placeRoutes(db, stats))
        .use(registrationRoutes(db, stats, media))
        .use(shotRoutes(db, stats))
        .use(mediaRoutes(db, stats, media));
};

// Typ der API fuer die Frontends (packages/shared-frontend/app/composables/useApi.ts)
export type App = ReturnType<typeof createApp>;
