import { healthSchema } from '@bipo/shared';
import { node } from '@elysiajs/node';
import { Elysia } from 'elysia';

export const app = new Elysia({ adapter: node(), prefix: '/api' })
    .get('/health', () => ({ status: 'ok' as const, time: Date.now() }), { response: healthSchema });

// Typ der API fuer die Frontends (packages/shared-frontend/app/composables/useApi.ts)
export type App = typeof app;
