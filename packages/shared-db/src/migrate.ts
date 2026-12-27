import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

// Spielt neue Migrationen ein. Fuehrt dieselbe Tabelle wie "prisma migrate deploy", damit beide zusammenpassen,
// braucht im Container aber weder die Prisma-CLI noch node_modules.
const MIGRATIONS_TABLE = `CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id" VARCHAR(36) PRIMARY KEY NOT NULL,
    "checksum" VARCHAR(64) NOT NULL,
    "finished_at" TIMESTAMPTZ,
    "migration_name" VARCHAR(255) NOT NULL,
    "logs" TEXT,
    "rolled_back_at" TIMESTAMPTZ,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "applied_steps_count" INTEGER NOT NULL DEFAULT 0
)`;

export const migrate = async (connectionString: string, folder: string) => {
    const client = new pg.Client({ connectionString });
    await client.connect();
    const applied: string[] = [];
    try {
        await client.query(MIGRATIONS_TABLE);
        const { rows } = await client.query<{ migration_name: string }>('SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL');
        const done = new Set(rows.map(row => row.migration_name));
        const names = readdirSync(folder).filter(name => existsSync(join(folder, name, 'migration.sql'))).sort();

        for (const name of names.filter(name => !done.has(name))) {
            const sql = readFileSync(join(folder, name, 'migration.sql'));
            await client.query('BEGIN');
            try {
                await client.query(sql.toString('utf8'));
                await client.query(
                    'INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count) VALUES ($1, $2, $3, now(), 1)',
                    [randomUUID(), createHash('sha256').update(sql).digest('hex'), name],
                );
                await client.query('COMMIT');
            } catch (error) {
                await client.query('ROLLBACK');
                throw new Error(`Migration ${name} fehlgeschlagen`, { cause: error });
            }
            applied.push(name);
        }
    } finally {
        await client.end();
    }
    return applied;
};
