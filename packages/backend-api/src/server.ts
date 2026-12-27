import { createDb } from '@bipo/shared-db';
import { createApp } from './app';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL fehlt');
const mediaFolder = process.env.MEDIA_DIR;
if (!mediaFolder) throw new Error('MEDIA_DIR fehlt');
const port = Number(process.env.PORT) || 3000;

createApp({ db: createDb(connectionString), mediaFolder }).listen({ port, hostname: '0.0.0.0' });
console.log(`API laeuft auf Port ${port}`);

// Ohne Handler ignoriert Node als erster Prozess im Container das Stoppen, und Docker wartet 10 Sekunden
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit(0));
