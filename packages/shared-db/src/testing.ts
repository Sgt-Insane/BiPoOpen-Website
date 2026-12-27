// Nur fuer Tests: PostgreSQL im Arbeitsspeicher mit allen Migrationen, optional gefuellt
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { load } from './import/load';
import type { LegacyData } from './import/legacy';
import { transform } from './import/transform';
import { createDb } from './index';
import { migrate } from './migrate';

export type { LegacyData, LegacyGame } from './import/legacy';

export const migrationsFolder = fileURLToPath(new URL('../prisma/migrations', import.meta.url));

// Leere Datenbank. Sie nimmt nur eine Verbindung gleichzeitig an
export const startTestServer = async () => {
    const server = new PGLiteSocketServer({ db: await PGlite.create(), port: 0, host: '127.0.0.1' });
    await server.start();
    return { url: `postgresql://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`, stop: () => server.stop() };
};

export const createTestDb = async (data?: LegacyData) => {
    const { url, stop } = await startTestServer();
    await migrate(url, migrationsFolder);
    const db = createDb(url, 1);
    if (data) await load(db, transform(data));
    return {
        db,
        close: async () => {
            await db.$disconnect();
            await stop();
        },
    };
};
