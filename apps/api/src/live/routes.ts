import { LIVE_TOKEN_HEADER, liveBindingSchema, liveCodeSchema, liveCreateSchema, liveDeviceInputSchema, liveGameSchema, liveSyncSchema } from '@bipo/shared';
import type { Db } from '@bipo/db';
import { Elysia } from 'elysia';
import { z } from 'zod';
import { authPlugin } from '../auth/plugin';
import { createLimit, getAddress, MINUTE } from '../limit';
import type { LiveService } from './service';

const params = z.object({ id: z.uuid() });
const joinedSchema = z.object({ live: liveGameSchema, code: z.string(), token: z.string(), deviceId: z.uuid() });
// isAccepted false: Ein anderes Geraet war schneller, live ist dessen Stand
const changedSchema = z.object({ isAccepted: z.boolean(), live: liveGameSchema });

// Laufende Spiele des BiPo Knecht. Zuschauen darf jeder, eintragen nur ein Geraet mit Schreibrecht (Token)
export const liveRoutes = (db: Db, live: LiveService) => {
    const createLimiter = createLimit('Zu viele Live-Spiele auf einmal', [{ max: 5, windowMs: MINUTE }, { max: 40, windowMs: 60 * MINUTE }]);
    // Codes sind kurz: Ausprobieren soll nicht gehen
    const codeLimiter = createLimit('Zu viele Versuche', [{ max: 30, windowMs: MINUTE }]);
    const getToken = (headers: Record<string, string | undefined>) => headers[LIVE_TOKEN_HEADER] ?? '';
    return new Elysia({ prefix: '/live' })
        .use(authPlugin(db))
        .get('/', () => live.list(), { permission: null, response: z.array(liveGameSchema) })
        .get('/:id', async ({ params, query }) => ({ live: await live.read(params.id, query.since) }),
            { permission: null, params, query: z.object({ since: z.coerce.number().int().optional() }), response: z.object({ live: liveGameSchema.nullable() }) })
        .post('/', ({ body, viewer, headers }) => createLimiter.run({ viewer, headers }, () => live.create(body)), { permission: 'game.create', body: liveCreateSchema, response: joinedSchema })
        .post('/peek', ({ body, headers }) => {
            codeLimiter.take(getAddress(headers));
            return live.peek(body.code);
        }, { permission: null, body: z.object({ code: liveCodeSchema }), response: liveGameSchema })
        .post('/join', ({ body, headers }) => {
            codeLimiter.take(getAddress(headers));
            return live.join(body.code, body.device.name, body.device.binding);
        }, { permission: 'game.create', body: z.object({ code: liveCodeSchema, device: liveDeviceInputSchema }), response: joinedSchema })
        .post('/:id/rematch', ({ params, headers }) => live.rematch(params.id, getToken(headers)), { permission: 'game.create', params, response: joinedSchema })
        .put('/:id', ({ params, body, headers }) => live.sync(params.id, getToken(headers), body.version, body.state), { permission: null, params, body: liveSyncSchema, response: changedSchema })
        .put('/:id/device', ({ params, body, headers }) => live.bind(params.id, getToken(headers), body), { permission: null, params, body: liveBindingSchema, response: changedSchema })
        .delete('/:id/devices/:deviceId', ({ params, headers }) => live.removeDevice(params.id, getToken(headers), params.deviceId),
            { permission: null, params: params.extend({ deviceId: z.uuid() }), response: changedSchema })
        .put('/:id/status', ({ params, body, headers }) => live.setStatus(params.id, getToken(headers), body.status), { permission: null, params, body: liveGameSchema.pick({ status: true }), response: changedSchema });
};
