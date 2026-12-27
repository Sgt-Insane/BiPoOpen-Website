import { playerSchema } from '@bipo/shared';
import type { Db } from '@bipo/shared-db';
import { Elysia } from 'elysia';
import { z } from 'zod';
import { listPlayers } from './service';

export const playerRoutes = (db: Db) => new Elysia({ prefix: '/players' })
    .get('/', () => listPlayers(db), { response: z.array(playerSchema) });
