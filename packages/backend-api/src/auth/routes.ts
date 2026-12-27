import { loginSchema, viewerSchema } from '@bipo/shared';
import type { Db } from '@bipo/shared-db';
import { Elysia } from 'elysia';
import { createLimit, getAddress, MINUTE } from '../limit';
import { authPlugin, SESSION_COOKIE } from './plugin';
import { getViewer, GUEST, login, logout, SESSION_SECONDS } from './sessions';

export const authRoutes = (db: Db) => {
    // Gegen das Durchprobieren von Passwoertern
    const limit = createLimit('Zu viele Versuche', [{ max: 10, windowMs: 15 * MINUTE }]);
    return new Elysia({ prefix: '/auth' })
        .use(authPlugin(db))
        .get('/me', ({ viewer }) => viewer, { permission: null, response: viewerSchema })
        .post('/login', async ({ body, cookie, headers }) => {
            const address = getAddress(headers);
            limit.take(address);
            const token = await login(db, body.name, body.password);
            limit.reset(address);
            cookie[SESSION_COOKIE]!.set({
                value: token,
                httpOnly: true,
                sameSite: 'lax',        // andere Seiten koennen so keine Aenderungen im Namen des Admins ausloesen
                secure: headers['x-forwarded-proto'] === 'https',   // setzt nginx
                path: '/',
                maxAge: SESSION_SECONDS,
            });
            return getViewer(db, token);
        }, { body: loginSchema, response: viewerSchema })
        .post('/logout', async ({ cookie }) => {
            const token = cookie[SESSION_COOKIE]?.value;
            if (typeof token === 'string') await logout(db, token);
            cookie[SESSION_COOKIE]!.set({ value: '', path: '/', maxAge: 0 });
            return GUEST;
        }, { response: viewerSchema });
};
