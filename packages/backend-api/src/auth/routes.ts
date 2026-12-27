import { loginSchema, viewerSchema } from '@bipo/shared';
import type { Db } from '@bipo/shared-db';
import { Elysia } from 'elysia';
import { createLoginLimit } from './loginLimit';
import { authPlugin, SESSION_COOKIE } from './plugin';
import { getViewer, GUEST, login, logout, SESSION_SECONDS } from './sessions';

export const authRoutes = (db: Db) => {
    const limit = createLoginLimit();
    return new Elysia({ prefix: '/auth' })
        .use(authPlugin(db))
        .get('/me', ({ viewer }) => viewer, { permission: null, response: viewerSchema })
        .post('/login', async ({ body, cookie, headers }) => {
            // Beide Angaben setzt nginx, von aussen lassen sie sich nicht faelschen
            const address = headers['x-real-ip'] ?? 'unbekannt';
            limit.start(address);
            const token = await login(db, body.name, body.password);
            limit.succeed(address);
            cookie[SESSION_COOKIE]!.set({
                value: token,
                httpOnly: true,
                sameSite: 'lax',        // andere Seiten koennen so keine Aenderungen im Namen des Admins ausloesen
                secure: headers['x-forwarded-proto'] === 'https',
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
